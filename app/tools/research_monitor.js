#!/usr/bin/env node
/* Optional maintainer-only literature search. It prints candidates for manual
   screening; it never edits the app, evidence library, rules or user records.
   Requires internet access to NCBI E-utilities and sends no user training data.
   PubMed search results are incomplete and are not an independent appraisal. */
'use strict';
const BASE='https://eutils.ncbi.nlm.nih.gov/entrez/eutils/';
const TOPIC='("resistance training" OR "strength training") AND (hypertrophy OR strength OR recovery)';
function options(args){
  let since=null,limit=20;
  for(let i=0;i<args.length;i++){
    if(args[i]==='--since') since=args[++i];
    else if(args[i]==='--limit') limit=Number(args[++i]);
    else throw new Error('Usage: node tools/research_monitor.js --since YYYY-MM-DD [--limit 1..50]');
  }
  const match=typeof since==='string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(since);
  const date=match ? new Date(Date.UTC(+match[1],+match[2]-1,+match[3])) : null;
  if(!match || date.getUTCFullYear()!==+match[1] || date.getUTCMonth()!==+match[2]-1 || date.getUTCDate()!==+match[3] ||
     !Number.isInteger(limit) || limit<1 || limit>50) throw new Error('Supply a valid --since YYYY-MM-DD and --limit from 1 to 50.');
  return {since,limit};
}
function urlFor(endpoint,params){const u=new URL(endpoint,BASE);Object.entries(params).forEach(([k,v])=>u.searchParams.set(k,String(v)));return u.href;}
async function json(fetcher,url){
  const r=await fetcher(url,{headers:{accept:'application/json'}});
  if(!r || !r.ok) throw new Error('PubMed request failed (HTTP '+(r && r.status || 'unknown')+'). No candidates were adopted.');
  return r.json();
}
async function researchCheck(config,fetcher=globalThis.fetch){
  if(typeof fetcher!=='function') throw new Error('A current Node.js version with fetch is required.');
  const opts=options(['--since',config.since,'--limit',String(config.limit)]);
  const query=TOPIC+' AND ("'+opts.since.replace(/-/g,'/')+'"[Date - Publication] : "3000"[Date - Publication])';
  const found=await json(fetcher,urlFor('esearch.fcgi',{db:'pubmed',term:query,retmode:'json',retmax:opts.limit,sort:'pub date'}));
  const ids=found && found.esearchresult && found.esearchresult.idlist;
  const count=Number(found && found.esearchresult && found.esearchresult.count);
  if(!Array.isArray(ids) || ids.some(id=>!/^\d+$/.test(id)) || !Number.isSafeInteger(count) || count<ids.length)
    throw new Error('Invalid PubMed search response.');
  if(!ids.length) return {source:'PubMed E-utilities',query,totalMatches:count,truncated:count>0,screeningRequired:true,automaticAdoption:false,records:[]};
  const result=await json(fetcher,urlFor('esummary.fcgi',{db:'pubmed',id:ids.join(','),retmode:'json'}));
  if(!result || !result.result || typeof result.result!=='object') throw new Error('Invalid PubMed summary response.');
  const records=ids.map(id=>{
    const r=result.result[id];if(!r || typeof r.title!=='string') throw new Error('A requested PubMed summary is missing.');
    const identifiers=Array.isArray(r.articleids)?r.articleids:[];
    const doi=identifiers.find(x=>x && x.idtype==='doi' && typeof x.value==='string');
    return {pmid:id,title:r.title,journal:typeof r.fulljournalname==='string'?r.fulljournalname:null,
      date:typeof r.pubdate==='string'?r.pubdate:null,doi:doi?doi.value:null,
      authors:Array.isArray(r.authors)?r.authors.map(a=>a && a.name).filter(x=>typeof x==='string'):[],
      quality:'not-appraised',population:null,methods:null,limitations:null,status:'screening-required'};
  });
  return {source:'PubMed E-utilities',query,totalMatches:count,truncated:count>ids.length,screeningRequired:true,automaticAdoption:false,records};
}
if(require.main===module){
  try{
    const config=options(process.argv.slice(2));
    researchCheck(config).then(out=>console.log(JSON.stringify(out,null,2))).catch(e=>{console.error(e.message);process.exitCode=1;});
  }catch(e){console.error(e.message);process.exitCode=1;}
}
module.exports={options,researchCheck};
