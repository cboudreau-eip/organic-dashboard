import {metricHeaders,moverHeaders,timingNote} from './monthly-updates.js';
import PptxGenJS from 'pptxgenjs';
import { meetingOutline, draftError } from './monthly-draft.js';

const agenda=[
  '0–5 min · Progress and decisions',
  '5–20 min · Organic performance',
  '20–35 min · Content and growth',
  '35–45 min · Technical SEO and AI visibility',
  '45–55 min · Cross-team delivery and CRO',
  '55–60 min · Commitments and next steps'
];
const ink='10392B',green='126846',lime='D6F881',muted='455E56',paper='FAFBF6';
const period=(p,long=false)=>new Date(p.start+'T12:00:00Z').toLocaleDateString('en-US',{month:long?'long':'short',year:'numeric',timeZone:'UTC'});
const number=n=>n.toLocaleString('en-US');
const value=(v,unit)=>v.status==='check'?'Check tracking':v.status==='partial'?'Partial':
  v.status!=='reported'||!Number.isFinite(v.value)?'Unavailable':
  unit==='rate'?v.value.toFixed(2)+'%':unit==='position'?v.value.toFixed(1):number(v.value);

function slotFor(item) {
  const start=item.slot.match(/^\s*(\d+)\s*[–—-]/);
  if (start) return [5,20,35,45,55,Infinity].findIndex(end=>Number(start[1])<end);
  return /technical|citation|aeo/i.test(item.slot)?3:/content|keyword/i.test(item.slot)?2:
    /cro|delivery/i.test(item.slot)?4:/performance/i.test(item.slot)?1:/commitment/i.test(item.slot)?5:0;
}

// Estimate wrap conservatively for wide letters and long URLs. Split long notes
// onto continuation slides rather than silently truncating editorial text.
function lines(text,width) {
  const result=[];
  for (const line of text.split(/\r?\n/)) {
    let part='',used=0;
    for (const word of line.split(/(\s+)/)) {
      if (used && used+word.length>width) {result.push(part.trim());part='';used=0;}
      for (const ch of word) {
        const size=/[MW@%]/.test(ch)?1.6:ch.codePointAt(0)>255?1.7:1;
        if (used+size>width) {result.push(part.trim());part='';used=0;}
        part+=ch;used+=size;
      }
    }
    if (part.trim()) result.push(part.trim());
  }
  return result;
}

export function monthlyPresentation(report,saved,generated) {
  const draft=saved?.draft;
  if (!report.analysis || !saved?.version || draftError(draft) || draft.sourceKey!==generated.draft.sourceKey)
    throw Error('Check and save the current draft first.');
  const {headline,findings,priority,supporting}=meetingOutline(draft);
  const items=[...priority,...supporting];
  const month=period(report.periods[0],true);
  const deck=new PptxGenJS();
  deck.layout='LAYOUT_WIDE';
  deck.author='MedicareFAQ';
  deck.title='Monthly Organic Growth Review — '+month;
  deck.theme={headFontFace:'Georgia',bodyFontFace:'Calibri',lang:'en-US'};
  let page=0;
  function text(slide,str,x,y,w,h,size,extra={}) {
    slide.addText(str,{x,y,w,h,margin:0,fontFace:'Calibri',fontSize:size,color:ink,
      valign:'middle',paraSpaceAfter:0,paraSpaceBefore:0,fit:'shrink',...extra});
  }
  function sheet(slot,title,dark=false) {
    const slide=deck.addSlide();
    slide.background={color:dark?ink:paper};
    page++;
    const accent=dark?lime:green;
    text(slide,agenda[slot],.65,.34,9,.33,15,{bold:true,color:accent});
    text(slide,month,9.7,.34,2.95,.33,15,{align:'right',color:accent});
    text(slide,title,.65,.86,12,.76,title.length>60?21:title.length>46?25:31,{fontFace:'Georgia',bold:true,color:dark?'FFFFFF':ink});
    text(slide,'MedicareFAQ.com     /     Monthly Organic Growth Review     /     Draft '+saved.version,.65,6.92,10,.27,12,{color:dark?'C4E2D3':muted});
    text(slide,String(page).padStart(2,'0'),11.65,6.92,1,.27,13,{align:'right',color:accent,bold:true});
    return slide;
  }
  // Each block has an editable caption and body. Keep the caption with its text.
  function notes(slot,title,blocks,dark=false) {
    let slide,y=7,part=0;
    for (const [label,body] of blocks) {
      if (!body?.trim()) continue;
      const rows=lines(body,72);
      let continued=false;
      while (rows.length) {
        let room=Math.floor((6.62-y-.38)/.37);
        if (room<Math.min(rows.length,5)) {
          slide=sheet(slot,title+(part++?' (continued)':''),dark);
          y=1.91;room=11;
        }
        const chunk=rows.splice(0,room);
        text(slide,label+(continued?' (continued)':''),.68,y,11.95,.32,15,{bold:true,color:dark?lime:green});
        text(slide,chunk.join('\n'),.68,y+.36,11.95,chunk.length*.37,19,{valign:'top',color:dark?'FFFFFF':ink});
        y+=.62+chunk.length*.37;
        continued=true;
      }
    }
  }
  const cover=deck.addSlide();
  cover.background={color:ink};page++;
  text(cover,'MedicareFAQ.com',.8,.66,11.7,.5,20,{bold:true,color:lime});
  text(cover,'Monthly Organic Growth Review',.8,1.55,11.8,1,42,{color:'FFFFFF',fontFace:'Georgia',bold:true});
  text(cover,month,.8,2.82,11,.68,32,{color:lime});
  const takeaway=headline.replace(/^\w+ \d{4} organic growth review — /i,'');
  if (lines(takeaway,65).length<=3) text(cover,takeaway,.8,3.8,11.6,1.45,22,{color:'FFFFFF'});
  text(cover,'Charlie Boudreau',.8,5.72,10,.49,21,{color:'FFFFFF',bold:true});
  text(cover,'60 minutes  ·  Discussion draft '+saved.version,.8,6.32,10,.4,16,{color:'C4E2D3'});

  const rank=i=>'Priority '+(priority.indexOf(i)+1);
  if (priority.length && priority.length<=3 && priority.every(i=>i.title.length<=74 && i.decision.length<=108)) {
    const opening=sheet(0,'Decisions for this meeting');
    text(opening,'Confirm completed work and outstanding blockers, then decide on these priorities.',.65,1.75,12,.53,18,{color:muted});
    priority.forEach((item,i)=>{
      const y=2.61+i*1.36;
      text(opening,String(i+1).padStart(2,'0'),.65,y,.83,.62,24,{bold:true,color:green});
      text(opening,item.title,1.55,y,11.1,.54,19,{bold:true});
      text(opening,item.decision || 'What should the team agree on?',1.55,y+.55,11.1,.68,17,{valign:'top',color:muted});
    });
  } else notes(0,'Decisions for this meeting',[
    ['Previous commitments','Confirm what the team finished and which blockers still need a decision.'],
    ...priority.map(i=>[rank(i),i.title]),
    ...(!priority.length?[['Priorities','Agree on the most important actions for next month.']]:[])
  ]);
  const rust='A53C26',gold='85480E';
  const reported=v=>v?.status==='reported' && Number.isFinite(v.value);
  // Keep the plotted data editable in PowerPoint. Exclude unreported periods entirely.
  function bars(slide,name,points,x,y,w,h) {
    if (points.length<2 || !points.every(p=>Number.isFinite(p.value) && p.value>=0) ||
        !points.some(p=>p.value>0)) return false;
    const ordered=points.slice().reverse();
    slide.addChart(deck.ChartType.bar,[{name,labels:ordered.map(p=>p.label),values:ordered.map(p=>p.value)}],{
      x,y,w,h,barDir:'bar',barGrouping:'clustered',gapSizePct:55,
      chartColors:ordered.map(p=>p.color),varyColors:true,
      catAxisLabelFontFace:'Calibri',catAxisLabelFontSize:14,catAxisLabelColor:ink,
      catAxisLineShow:false,catAxisMajorTickMark:'none',catAxisMinorTickMark:'none',
      valAxisMinVal:0,valAxisMaxVal:Math.ceil(Math.max(...points.map(p=>p.value))*1.36),
      valAxisHidden:true,valGridLine:{style:'none'},catAxisLabelFrequency:1,
      showValue:true,dataLabelPosition:'outEnd',dataLabelFormatCode:'#,##0',
      dataLabelColor:ink,dataLabelFormatBold:true,dataLabelFormatFontSize:15,
      showLegend:false,showTitle:false,showBorder:false,showCatName:false,
      altText:name+' · '+points.map(p=>p.label+' '+number(p.value)).join(', ')
    });
    return true;
  }
  function monthlyChange(row,index=0) {
    const d=row.changes[index];
    return reported(row.values[0]) && reported(row.values[index+1]) && Number.isFinite(d?.value)
      ?(d.value>0?'+':'')+d.value.toFixed(row.unit==='rate'?2:1)+d.suffix:'—';
  }
  function direction(row,index=0) {
    const delta=row.changes[index]?.value;
    if (monthlyChange(row,index)==='—' || !delta) return muted;
    return (row.unit==='position'?delta<0:delta>0)?green:rust;
  }
  function overview() {
    const keyMetrics=[['traffic','sessions','Organic sessions'],['google','clicks','Google clicks'],
      ['bing','clicks','Bing clicks'],['conversion','quoteStarts','Quote starts']];
    const metrics=keyMetrics.flatMap(([id,key,label])=>{
      const row=report.sections.find(s=>s.id===id)?.rows.find(r=>r.key===key);
      return row && reported(row.values[0])?[{row,label}]:[];
    });
    if (!metrics.length || lines(headline,54).length>4) {
      notes(1,'What changed this month',[['Main finding',headline],...findings.map((f,i)=>['Finding '+(i+1),f])]);
      return;
    }
    const slide=sheet(1,'Performance at a glance',true);
    text(slide,headline,.65,1.85,12,2.16,27,{color:'FFFFFF',bold:true});
    metrics.forEach(({row,label},i)=>{
      const width=12/metrics.length,x=.65+i*width;
      text(slide,label,x,4.36,width-.08,.38,16,{color:'C4E2D3'});
      text(slide,value(row.values[0],row.unit),x,4.8,width-.08,.7,34,{color:'FFFFFF',fontFace:'Georgia',bold:true});
      const change=monthlyChange(row);
      text(slide,change==='—'?'No comparison':change+' vs. '+period(report.periods[1]),x,5.65,width-.08,.45,16,
        {color:direction(row)===rust?'FFA88D':direction(row)===green?lime:'C4E2D3',bold:true});
    });
    // Only move verbatim generated metric recaps into notes. Always show edited findings.
    const recaps=new Set((report.analysis.movements||[]).filter(f=>metrics.some(m=>f.startsWith(m.label+' ')) && !f.includes('daily average')));
    const drivers=(report.analysis.drivers||[]).filter(d=>findings.includes(d.headline+' '+d.text) &&
      [d.net,d.exposure,d.ctr].every(Number.isFinite));
    if (drivers.length) {
      const comparison=sheet(1,'What explains the change in search clicks?');
      const signed=n=>(n>0?'+':'')+number(n);
      text(comparison,'Estimated click change from '+period(report.periods[1])+' to '+period(report.periods[0]),.65,1.73,12,.45,18,{color:muted});
      const columns=['Search engine','From impressions','From click-through rate','Net clicks'];
      columns.forEach((label,j)=>text(comparison,label,.65+j*3,2.68,2.94,.4,16,{bold:true,color:green}));
      drivers.forEach((d,i)=>{
        recaps.add(d.headline+' '+d.text);
        const y=3.17+i*1.23;
        text(comparison,d.source,.65,y,2.9,.67,23,{bold:true});
        [d.exposure,d.ctr,d.net].forEach((n,j)=>text(comparison,signed(n),3.65+j*3,y,2.9,.67,29,{bold:true,color:n<0?rust:n>0?green:muted}));
      });
      const factors=drivers.map(d=>{
        const diff=Math.abs(d.exposure)-Math.abs(d.ctr);
        return d.source+' saw '+(diff===0?'equal effects from both factors':diff>0?'a larger effect from impressions':'a larger effect from click-through rate')+'.';
      });
      text(comparison,factors.join(' '),.65,5.43,12,.69,17,{bold:true});
      text(comparison,'The estimate applies last month’s click-through rate to the change in impressions. It cannot establish cause.',.65,6.19,12,.5,14,{color:muted});
      comparison.addNotes(drivers.map(d=>d.headline+'\n'+d.text).join('\n'));
    }
    const detail=findings.filter(f=>!recaps.has(f));
    if (findings.length) slide.addNotes(findings.join('\n'));
    notes(1,'What changed this month',detail.map((f,i)=>['Finding '+(i+1),f]));
  }
  function scorecard(section) {
    const row=section.rows[0];
    const points=row.values.flatMap((v,i)=>reported(v)?[{label:period(report.periods[i]),value:v.value,color:[green,'72AE98','ADCBC2'][i]}]:[]);
    const compact=reported(row.values[0]) && section.rows.length<=4 && points.length>=2 && points.some(p=>p.value>0);
    const slide=sheet(1,section.name);
    const headers=['Metric',...report.periods.map(p=>period(p)),'vs. last month','vs. last year'];
    const rows=section.rows.map(r=>[r.label,...r.values.map(v=>value(v,r.unit)),...r.changes.map((_,i)=>monthlyChange(r,i))]);
    const warnings=[...new Set(section.rows.filter(r=>!reported(r.values[0]) && r.values[0].note).map(r=>{
      const note=r.values[0].note;
      if (section.id!=='leads') return note;
      return (/^(gross|approved)/.test(r.key)?'Policies':r.label)+' · '+note.split(' · leads through')[0];
    }))];
    if (section.id==='leads') {
      const through=section.rows[0].values[0].note?.split(' · leads through ')[1];
      if (through) warnings.push('Leads through '+through);
    }
    const context=[section.scope,...warnings,section.id==='google'?'Lower average position is better.':''].filter(Boolean);
    if (compact) {
      bars(slide,row.label,points,5.83,1.68,6.84,1.99);
      text(slide,row.label,.65,1.77,4.8,.33,16,{color:muted,bold:true});
      text(slide,rows[0][1],.65,2.13,2.75,.71,32,{fontFace:'Georgia',bold:true});
      if (rows[0][4]!=='—') {
        text(slide,rows[0][4],3.53,2.08,2.25,.47,23,{bold:true,color:direction(row)});
        text(slide,'vs. '+period(report.periods[1]),3.53,2.56,2.25,.31,13,{color:muted});
      }
      text(slide,context.join('  ·  '),.65,2.94,5.15,.72,14,{color:warnings.length?gold:muted});
    } else {
      text(slide,context.join('  ·  '),.65,1.73,12,.88,16,{color:warnings.length?gold:muted});
    }
    const table=[headers,...rows].map((cells,i)=>cells.map((str,j)=>({text:str,options:{
      align:j?'right':'left',bold:!i||j===1||j>3,
      color:!i?'FFFFFF':/Partial|Check tracking/.test(str)?gold:j>3?direction(section.rows[i-1],j-4):ink,
      fill:{color:!i?ink:j===1?'E0F3CB':i%2?'FFFFFF':'EDF2EB'}
    }})));
    slide.addTable(table,{x:.65,y:compact?3.86:2.8,w:12,colW:[3.25,1.65,1.65,1.65,1.9,1.9],
      fontFace:'Calibri',fontSize:14,rowH:compact ? .46 : .47,margin:[.035,.07,.035,.07],valign:'middle',
      border:{type:'none'},autoPage:false});
    text(slide,'A dash means the comparison is unavailable. Rate changes use percentage points (pp).',.65,6.32,12,.36,14,{color:muted});
  }
  function updateTable(slide,headers,rows,widths,y,rowH,fontSize) {
    const table=[headers,...rows].map((row,i)=>row.map((str,j)=>({
      text:str,options:{align:j?'right':'left',bold:!i||j===0,
        color:!i?'FFFFFF':/^(Partial|Check tracking|Unavailable)/.test(str)?gold:str.startsWith('-')?rust:str.startsWith('+')?green:ink,
        fill:{color:!i?ink:i%2?'ECF4E6':'FFFFFF'}}
    })));
    slide.addTable(table,{x:.65,y,w:12,colW:widths,fontFace:'Calibri',fontSize,rowH,
      margin:[.025,.065,.025,.065],valign:'middle',border:{type:'none'},autoPage:false});
  }
  function googleSlides(updates) {
    if (!updates) return;
    const information=updates.events.filter(e=>!e.rows.length);
    const analyzed=updates.events.filter(e=>e.rows.length);
    const notice=information.length===1 && !information[0].start && analyzed[0]?.rows.length===3?information[0]:null;
    for (const e of analyzed) {
      const slide=sheet(1,e.name);
      text(slide,e.timeline+'   /   '+e.message,.65,1.66,10,.62,15,{color:muted});
      text(slide,'Google record',10.75,1.66,1.9,.62,15,{align:'right',hyperlink:{url:e.url}});
      updateTable(slide,metricHeaders,e.rows,[1.73,2.98,1.18,1.47,1.8,1.14,1.7],2.46,.46,14);
      if (notice && e===analyzed[0]) {
        text(slide,notice.name+' · '+notice.timeline+' · No rollout data yet',.65,4.41,12,.35,15,{hyperlink:{url:notice.url}});
      }
      const plotted=bars(slide,'Google clicks',e.rows.map(r=>({label:r[0],value:Number(r[2].replaceAll(',','')),color:r[0].includes('efore')?'72AE98':green})),6.58,4.81,6.1,1.85);
      text(slide,e.summary.replace('     /     ','\n'),.65,4.83,plotted?5.9:12,.81,17,{bold:true});
      text(slide,'Equal windows can extend beyond the month. Lower position is better.',.65,5.69,5.85,.51,13);
      text(slide,timingNote,.65,6.23,5.89,.53,12,{color:muted});
      for (const phase of e.phases.filter(p=>!p.error)) {
        const detail=sheet(1,phase.label+' rollout · Click changes');
        text(detail,e.name+'   /   '+phase.start+' to '+phase.end+' vs. '+phase.selection.priorStart+' to '+phase.selection.priorEnd+
          (phase.early?'   /   Early results':''),.65,1.63,12,.5,16,{color:muted});
        const full=[];
        for (const [index,kind] of ['pages','queries'].entries()) {
          const y=2.24+index*2.03;
          const rows=phase[kind].map(({cells})=>{
            full.push(cells.join('   /   '));
            const name=cells[0];
            return [name.length>62?name.slice(0,59)+'…':name,...cells.slice(1)];
          });
          if (rows.length) updateTable(detail,[index?'Search term':'Page',moverHeaders[1],phase.label,moverHeaders[3]],rows,[7.6,1.4,1.4,1.6],y,.36,14);
          else text(detail,index?'No matched query changes available.':'No matched page changes available.',.65,y,12,.5,16);
        }
        if (full.length) detail.addNotes(full.join('\n'));
        text(detail,phase.note+' Full labels in notes.',.65,6.28,12,.42,14,{color:muted});
      }
      const basis=e.name+' · '+e.basis+' vs. before';
      if (e.actions.every(([,body])=>body.length<=165)) {
        const steps=sheet(1,'Suggested recovery actions');
        text(steps,basis,.65,1.57,12,.34,15,{color:muted});
        e.actions.forEach(([label,body],i)=>{
          const y=2.05+i*1.17;
          text(steps,(i+1)+'. '+label,.65,y,12,.31,16,{bold:true,color:green});
          text(steps,body,.65,y+.34,12,.78,17,{valign:'top'});
        });
      } else notes(1,'Suggested recovery actions',[[basis,'Verify each suspected cause before editing.'],...e.actions]);
    }
    if ((!notice && information.length) || updates.message) {
      notes(1,'Google update timeline',[
        ...(updates.message?[['Google Search Status Dashboard',updates.message]]:[]),
        ...information.map(e=>[e.name,e.timeline+'\n'+e.message+'\n'+e.url])
      ]);
    }
  }
  function discuss(item,slot) {
    const original=generated.evidence.get(item.id);
    const label=priority.includes(item)?rank(item):'Recommendation '+(supporting.indexOf(item)+1);
    const lead=(item.owner||'To assign')+' · '+(item.due||'Date to agree');
    const evidence=[original?.evidence,original?.context,original?.href].filter(Boolean).join('\n');
    const decision=lines(item.decision,74);
    // Standard decisions fit one slide. Include the original context in speaker
    // notes without treating a matching topic as a verified cause.
    if (item.title.length<=76 && item.slot.length<=45 && lead.length<=65 &&
        decision.length<=2 && lines(item.action,48).length<=5 && lines(item.measure,33).length<=5) {
      const slide=sheet(slot,item.title);
      text(slide,label+'   /   Decision needed',.68,1.76,12,.34,15,{color:green,bold:true});
      if (original?.evidence && lines(original.evidence,100).length===1)
        text(slide,original.evidence,.68,5.6,12,.39,14,{color:muted});
      text(slide,item.decision || 'What should the team agree on?',.68,2.19,12,.83,20,{bold:true});
      text(slide,'Proposed action',.68,3.28,7.22,.34,16,{color:green,bold:true});
      text(slide,item.action || 'Agree on the next action.',.68,3.8,6.9,1.76,17,{valign:'top'});
      text(slide,'Success measure',8.1,3.28,4.44,.34,16,{color:green,bold:true});
      text(slide,item.measure || 'Choose a measure and a review date.',8.1,3.8,4.55,1.76,17,{valign:'top'});
      text(slide,'Proposed lead and deadline   /   '+lead,.68,6.14,9.28,.42,15,{bold:true});
      if (original?.href) text(slide,'Open target page',10.1,6.14,2.55,.42,15,{align:'right',hyperlink:{url:original.href}});
      else if (evidence) text(slide,'Evidence in notes',10.1,6.14,2.55,.42,14,{color:muted,align:'right'});
      slide.addNotes([item.slot,evidence].filter(Boolean).join('\n'));
      return;
    }
    const title=item.title.length<=45?item.title:label+' for discussion';
    const topic=title===item.title?'':item.title;
    const blocks=[
      [label+(item.slot && item.slot.length<=45?' · '+item.slot:''),topic || item.decision || item.action || item.title],
      ['Agenda slot',item.slot.length>45?item.slot:''],
      ['Decision needed',topic?item.decision:''],
      ['Proposed action',topic || item.decision?item.action:''],
      ['Evidence',original?.evidence],
      ['Context',original?.context],
      ['Target page',original?.href],
      ['Success measure',item.measure],
      ['Proposed lead and deadline',(item.owner||'To assign')+' · '+(item.due||'Date to agree')]
    ];
    notes(slot,title,blocks);
  }
  for (let slot=0;slot<6;slot++) {
    const sectionItems=items.filter(i=>slotFor(i)===slot);
    if (slot===1) {
      overview();
      report.sections.forEach(section=>{
        scorecard(section);
        if (section.id==='google') googleSlides(report.updates);
      });
      const funnel=report.sections.find(s=>s.id==='conversion');
      if (report.pages?.length && funnel) {
        const verified=funnel.coverage[0]==='Reported';
        const pages=report.pages.slice(0,3);
        const slide=sheet(1,'Landing pages by eligible sessions');
        text(slide,verified?'PostHog · Contact rates use eligible sessions on each page.':
          'PostHog · Contact rates are withheld until the team verifies tracking and coverage.',.65,1.75,12,.5,16,{color:verified?muted:gold});
        const plotted=bars(slide,'Eligible sessions',pages.map((p,i)=>({label:'Page '+(i+1),value:p.sessions,color:green})),.65,2.55,5.3,3.87);
        const full=[];
        pages.forEach((p,i)=>{
          const y=2.5+i*1.36;
          const detail=number(p.sessions)+' eligible sessions · '+number(p.quoteStarts)+(p.quoteStarts===1?' quote start':' quote starts')+
            (verified && Number.isFinite(p.rate)?' · '+p.rate.toFixed(2)+'% contact rate':'');
          full.push(p.page+'\n'+detail);
          const x=plotted?6.2:.65;
          text(slide,(i+1)+'. '+(p.page.length>75?p.page.slice(0,72)+'…':p.page),x,y,12.65-x,.69,16,{bold:true});
          text(slide,detail,x,y+.71,12.65-x,.45,14,{color:green});
        });
        slide.addNotes(full.join('\n'));
      }
      const coverage=sheet(1,'Which results can we trust?');
      updateTable(coverage,['Source',...report.periods.map(p=>period(p))],report.sections.map(s=>[s.name,...s.coverage]),
        [4.2,2.6,2.6,2.6],1.94,.49,15);
      text(coverage,'Confirm revenue, first-year policy value and four-month persistency with Ben. These figures are unverified.',.65,5.08,12,.68,17,{bold:true,color:gold});
      text(coverage,'Calendar months vary in length. Check seasonality, site changes and tracking before attributing a cause.',.65,5.91,12,.65,16,{color:muted});
    }
    if (slot===2 || slot===3) {
      const entry=report.snapshots[slot-2],snapshot=entry?.results[0];
      const metrics=Object.entries(snapshot?.metrics || {}).map(([key,v])=>key+' — '+(Number.isFinite(v)?number(v):'Unavailable')).join('   /   ');
      const detail=snapshot?.issue || (metrics?[snapshot.start===snapshot.end?snapshot.end:snapshot.start+' to '+snapshot.end,
        snapshot.scope,metrics,snapshot.end<report.periods[0].end?'This snapshot ends before month close.':''].filter(Boolean).join('\n'):'No verified snapshot available.');
      const title=slot===2?'Content priorities for next month':'Technical SEO and AI visibility';
      const prompts=slot===2?[
        ['Content decisions','Which pages should we protect, update or create? Agree on the audience, search intent and deliverable for each page.'],
        ['Supporting work','Identify internal links, downloads or videos that would help readers.']
      ]:[
        ['Technical checks','Confirm crawl, indexing and site speed findings with the team. This review includes no technical audit results.'],
        ['AI citations','Which answers need stronger sources? Choose a page to check and agree on how to track citations.']
      ];
      const measures=Object.entries(snapshot?.metrics || {});
      if (snapshot?.issue || measures.length!==3) {
        notes(slot,title,[[entry?.name || (slot===2?'Semrush':'Otterly'),detail],...prompts]);
      } else {
        const slide=sheet(slot,title);
        const dates=snapshot.start===snapshot.end?snapshot.end:snapshot.start+' to '+snapshot.end;
        text(slide,[entry.name,dates,snapshot.scope].filter(Boolean).join('  ·  '),.65,1.72,12,.55,16,{color:muted});
        measures.forEach(([label,v],i)=>{
          text(slide,label,.65+i*4,2.66,3.93,.42,17,{bold:true,color:green});
          text(slide,Number.isFinite(v)?number(v):'Unavailable',.65+i*4,3.12,3.93,.69,30,{fontFace:'Georgia',bold:true});
        });
        if (snapshot.end<report.periods[0].end)
          text(slide,'This snapshot ends before month close.',.65,3.94,12,.42,16,{color:gold,bold:true});
        prompts.forEach(([label,body],i)=>{
          text(slide,label,.65+i*6.2,4.79,5.77,.4,17,{bold:true,color:green});
          text(slide,body,.65+i*6.2,5.24,5.77,1.42,17,{valign:'top'});
        });
      }
    }
    if (slot===4) notes(4,'Cross-team decisions',[
      ['Tonya · Conversion testing','Confirm active tests, results and capacity for the next organic conversion test. Keep detailed experiment planning in the CRO meeting.'],
      ['Matt and Nadav · UX and video','Choose the priority pages that need design, development or video support. Confirm what can be delivered next month.'],
      ['Ben · Reporting','Agree on who will verify the missing business data and when the team can review it.']
    ]);
    sectionItems.forEach(item=>discuss(item,slot));
    if (slot===5 && priority.length && priority.length<=3 && priority.every(i=>i.title.length<=80 && i.owner.length<45)) {
      const slide=sheet(5,'Commitments and next steps',true);
      text(slide,'Confirm each proposed lead, deadline and success measure before closing.',.65,1.75,12,.5,18,{color:'FFFFFF'});
      priority.forEach((item,i)=>{
        const top=2.48+i*1.16;
        text(slide,String(i+1),.65,top,.58,.6,24,{bold:true,color:lime});
        text(slide,item.title,1.27,top,7.23,.87,19,{color:'FFFFFF',bold:true});
        text(slide,item.owner || 'Lead to agree',8.72,top,3.9,.47,17,{color:lime,bold:true});
        text(slide,item.due || 'Deadline to agree',8.72,top+.5,3.9,.37,15,{color:'FFFFFF'});
      });
      text(slide,'Record unresolved blockers and agree on the next review date.',.65,6.19,12,.4,16,{color:lime});
    } else if (slot===5) notes(5,'Commitments and next steps',[
      ...priority.map(i=>[rank(i)+' · Proposed',i.title+'\n'+(i.owner || 'Lead to agree')+' · '+(i.due || 'Deadline to agree')]),
      ['Before closing','Record decisions, owners, deadlines and success measures. Carry unresolved blockers into the next review and confirm how the work supports the roadmap.']
    ],true);
  }
  return deck;
}

export async function exportPowerPoint(report,saved,generated) {
  const deck=monthlyPresentation(report,saved,generated);
  await deck.writeFile({fileName:'MedicareFAQ-Organic-Growth-'+report.month+'.pptx',compression:true});
}
