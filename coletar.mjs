// Coletor de CDI e dólar (índices públicos) para GitHub Actions. Sem credencial e sem dado pessoal: lê as fontes e escreve um arquivo.
// Fonte: Banco Central (SGS), conferido com o IPEA nas datas em comum; se o SGS falhar, IPEA. Quem consome o arquivo deve validá-lo.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {pathToFileURL} from 'node:url';

const DIAS_CORRIDOS=100,PONTOS=60,ATRASO_MAXIMO_DIAS=7;
const SERIES={CDI:{sgs:12,ipea:['SGS366_CDI366']},USD:{sgs:1,ipea:['GM366_ERV366','GM366_ERC366']}};
const iso=d=>d.toISOString().slice(0,10),br=d=>d.split('-').reverse().join('/');
/** Fim de semana e feriados bancários nacionais (o IPEA traz linhas neles; o SGS não). */
export function semExpediente(d){
 const dia=new Date(d+'T12:00:00Z').getUTCDay();if(dia===0||dia===6)return true;
 const a=+d.slice(0,4);if(['01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25'].includes(d.slice(5)))return true;
 const c=Math.floor(a/100),g=a%19,h=(c-Math.floor(c/4)-Math.floor((8*c+13)/25)+19*g+15)%30,i=h-Math.floor(h/28)*(1-Math.floor(29/(h+1))*Math.floor((21-g)/11));
 const l=i-((a+Math.floor(a/4)+i+2-c+Math.floor(c/4))%7),mes=3+Math.floor((l+40)/44),pascoa=Date.UTC(a,mes-1,l+28-31*Math.floor(mes/4),12);
 return [-48,-47,-2,60].some(n=>iso(new Date(pascoa+n*864e5))===d);
}
async function json(buscar,url,ms=30000){const r=await buscar(url,{headers:{accept:'application/json'},signal:AbortSignal.timeout(ms)});if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}
async function doSgs(buscar,i,de,ate){
 const l=await json(buscar,`https://api.bcb.gov.br/dados/serie/bcdata.sgs.${SERIES[i].sgs}/dados?formato=json&dataInicial=${br(de)}&dataFinal=${br(ate)}`);
 return l.map(x=>[x.data.split('/').reverse().join('-'),x.valor]);
}
async function doIpea(buscar,i,de,ate){
 const [venda,compra]=await Promise.all(SERIES[i].ipea.map(async s=>new Map((await json(buscar,`https://www.ipeadata.gov.br/api/odata4/ValoresSerie(SERCODIGO='${s}')`,90000)).value
  .filter(x=>x.SERCODIGO===s&&typeof x.VALVALOR==='number').map(x=>[x.VALDATA.slice(0,10),String(x.VALVALOR)]))));
 return [...venda].filter(([d])=>d>=de&&d<=ate&&!semExpediente(d)).map(([d,v])=>compra?[d,v,compra.get(d)??null]:[d,v]);
}
const pronta=p=>{const u=p.slice(-PONTOS);if(!u.length||u.some((x,k)=>x.some(v=>v===null||v===undefined||v==='')||(k&&x[0]<=u[k-1][0])))throw new Error('série vazia, incompleta ou fora de ordem');return u};
/** Cada indicador falha sozinho; o que falhar ou divergir mantém o trecho anterior (a data dele mostra o atraso). Nada é inventado. */
export async function coletar({buscar=fetch,hoje=iso(new Date()),anterior=null}={}){
 const dias=n=>iso(new Date(Date.parse(hoje+'T12:00:00Z')-n*864e5)),de=dias(DIAS_CORRIDOS),series={},falhas=[],avisos=[];
 for(const i of Object.keys(SERIES)){
  const lidas={},erros=[];
  await Promise.all([['sgs',doSgs],['ipea',doIpea]].map(async([fonte,ler])=>{
   try{lidas[fonte]=pronta(await ler(buscar,i,de,hoje))}catch(e){erros.push(fonte+': '+e.message)}
  }));
  const fonte=lidas.sgs?'sgs':lidas.ipea?'ipea':null;
  let problema=fonte?null:erros.join('; ');
  if(lidas.sgs&&lidas.ipea){
   const outra=new Map(lidas.ipea.map(p=>[p[0],p]));
   const difere=lidas.sgs.find(p=>outra.has(p[0])&&Number(outra.get(p[0])[1])!==Number(p[1]));
   if(difere)problema=`Banco Central e IPEA divergem em ${difere[0]}`;
  }else if(fonte)avisos.push(`${i} sem conferência entre fontes (${erros.join('; ')})`);
  if(problema){falhas.push(`${i} (${problema})`);if(anterior?.series?.[i])series[i]=anterior.series[i]}
  else series[i]={fonte,pontos:lidas[fonte]};
  const ultimo=series[i]?.pontos.at(-1)[0];
  if(ultimo&&ultimo<dias(ATRASO_MAXIMO_DIAS))falhas.push(`${i} desatualizado: último dia ${ultimo}`);
 }
 return {arquivo:{v:1,series},falhas,avisos};
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href){
 const saida=process.argv[2]??'dados/indicadores.json';
 let anterior=null;try{anterior=JSON.parse(readFileSync(saida,'utf8'))}catch{/* primeira execução */}
 const {arquivo,falhas,avisos}=await coletar({anterior});
 if(Object.keys(arquivo.series).length){mkdirSync(dirname(saida),{recursive:true});writeFileSync(saida,JSON.stringify(arquivo)+'\n')}
 for(const i of Object.keys(arquivo.series))console.log(i,arquivo.series[i].fonte,'até',arquivo.series[i].pontos.at(-1)[0]);
 for(const a of avisos)console.log('::warning::'+a);
 if(falhas.length){console.error('Atenção: '+falhas.join(' | '));process.exitCode=1}
}
