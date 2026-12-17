/* Literature monitor is opt-in, non-adopting and tested without network. */
const {options,researchCheck}=require('../tools/research_monitor');
let passed=0,failed=0;
function check(name,ok){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name);}}
(async()=>{
  check('explicit valid date and bounded limit are required',options(['--since','2026-01-03','--limit','5']).limit===5);
  let bad=0;for(const args of [[],['--since','2026-02-31'],['--since','2026-01-01','--limit','51'],['--since','2026-01-01','--write']]){
    try{options(args);}catch(e){bad++;}
  }
  check('invalid dates, unbounded limits and write options are rejected',bad===4);
  const calls=[];
  const fetcher=async(url,opts)=>{
    calls.push([new URL(url),opts]);
    if(url.includes('esearch.fcgi'))return {ok:true,json:async()=>({esearchresult:{count:'10',idlist:['12345','98765']}})};
    return {ok:true,json:async()=>({result:{'12345':{title:'Example title',fulljournalname:'Journal',pubdate:'2026 Jan',
      authors:[{name:'Example AB'}],articleids:[{idtype:'doi',value:'10.1/example'}]},
      '98765':{title:'Second title',authors:[],articleids:[]}}})};
  };
  const out=await researchCheck({since:'2026-01-01',limit:2},fetcher);
  check('only public literature query metadata is sent to the fixed NCBI endpoint',calls.length===2 &&
    calls.every(([u,o])=>u.hostname==='eutils.ncbi.nlm.nih.gov' && o.headers.accept==='application/json') &&
    calls[0][0].searchParams.get('term').includes('resistance training') && !calls[0][0].searchParams.has('user'));
  check('search results retain real returned identifiers and unknown metadata stays null',out.records.length===2 &&
    out.records[0].pmid==='12345' && out.records[0].doi==='10.1/example' && out.records[0].population===null && out.records[0].quality==='not-appraised');
  check('candidate screening cannot automatically modify recommendations',out.screeningRequired && !out.automaticAdoption &&
    out.records.every(r=>r.status==='screening-required'));
  check('limited search results are visibly marked truncated',out.totalMatches===10 && out.truncated);
  const empty=await researchCheck({since:'2026-01-01',limit:20},async()=>({ok:true,json:async()=>({esearchresult:{count:'0',idlist:[]}})}));
  check('an empty search remains an empty candidate list',empty.records.length===0 && empty.totalMatches===0 && !empty.truncated);
  let errors=0;
  for(const fetch of [async()=>({ok:false,status:503}),async()=>({ok:true,json:async()=>({esearchresult:{count:'2',idlist:['bad']}})})]){
    try{await researchCheck({since:'2026-01-01',limit:20},fetch);}catch(e){errors++;}
  }
  check('network failures and malformed responses fail closed',errors===2);
  console.log(`\n${passed} passed, ${failed} failed`);if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
