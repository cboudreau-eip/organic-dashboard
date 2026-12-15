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
    text(slide,title,.65,.86,12,.76,31,{fontFace:'Georgia',bold:true,color:dark?'FFFFFF':ink});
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
  text(cover,'Monthly Organic Growth Review',.8,1.55,11.8,1,44,{color:'FFFFFF',fontFace:'Georgia',bold:true});
  text(cover,month,.8,2.82,11,.68,32,{color:lime});
  text(cover,'Charlie Boudreau',.8,5.72,10,.49,21,{color:'FFFFFF',bold:true});
  text(cover,'60 minutes  ·  Discussion draft '+saved.version,.8,6.32,10,.4,16,{color:'C4E2D3'});

  const rank=i=>'Priority '+(priority.indexOf(i)+1);
  notes(0,'Decisions for this meeting',[
    ['Previous commitments','Confirm what the team finished and which blockers still need a decision.'],
    ...priority.map(i=>[rank(i),i.title]),
    ...(!priority.length?[['Priorities','Agree on the most important actions for next month.']]:[])
  ]);
  function scorecard(section) {
    const slide=sheet(1,section.name);
    const headers=['Metric',...report.periods.map(p=>period(p)),'vs. last month','vs. last year'];
    const rows=section.rows.map(row=>{
      const change=(d,index)=>!d || row.values[0].status!=='reported' || row.values[index+1].status!=='reported'?'—':
        (d.value>0?'+':'')+d.value.toFixed(row.unit==='rate'?2:1)+d.suffix;
      return [row.label,...row.values.map(v=>value(v,row.unit)),...row.changes.map(change)];
    });
    const notes=[...new Set(section.rows.map(r=>r.values[0]).filter(v=>v.status!=='reported').map(v=>v.note))];
    const context=[section.scope,...notes,section.id==='google'?'Lower average position is better.':''].filter(Boolean);
    text(slide,context.join('  ·  '),.65,1.68,12,.86,15,{color:notes.length?'85480E':muted});
    const table=[headers,...rows].map((row,i)=>row.map((str,j)=>({text:str,options:{
      align:j?'right':'left',bold:!i||j===1,color:!i?'FFFFFF':/Partial|Check tracking/.test(str)?'85480E':ink,
      fill:{color:!i?ink:j===1?'E0F3CB':i%2?'FFFFFF':'EDF2EB'}
    }})));
    slide.addTable(table,{x:.65,y:2.68,w:12,colW:[3.25,1.65,1.65,1.65,1.9,1.9],
      fontFace:'Calibri',fontSize:14,rowH:.48,margin:[.035,.07,.035,.07],valign:'middle',
      border:{type:'none'},autoPage:false});
    text(slide,'A dash means the comparison is unavailable. Rate changes use percentage points (pp).',.65,6.31,12,.36,14,{color:muted});
  }
  function updateTable(slide,headers,rows,widths,y,rowH,fontSize) {
    const table=[headers,...rows].map((row,i)=>row.map((str,j)=>({
      text:str,options:{align:j?'right':'left',bold:!i||j===0,
        color:!i?'FFFFFF':str.startsWith('-')?'9F321E':ink,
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
      text(slide,e.summary,.65,4.91,12,.52,21,{color:green,bold:true});
      text(slide,'Changes compare clicks over equal windows that can extend beyond the month. Lower average position is better.',.65,5.55,12,.51,15);
      text(slide,timingNote,.65,6.12,12,.58,14,{color:muted});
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
    const decision=lines(item.decision,74),action=lines(item.action,74),measure=lines(item.measure,74);
    // Standard decisions fit one slide. Include the original context in speaker
    // notes without treating a matching topic as a verified cause.
    if (item.title.length<=76 && item.slot.length<=45 && lead.length<=65 &&
        decision.length<=2 && action.length<=3 && measure.length<=2) {
      const slide=sheet(slot,item.title);
      text(slide,label+'   /   '+(item.slot || 'Open discussion'),.68,1.76,12,.34,15,{color:green,bold:true});
      text(slide,decision.join('\n') || 'What should the team agree on?',.68,2.19,12,.83,22,{bold:true});
      text(slide,'Proposed action',.68,3.18,12,.3,15,{color:green,bold:true});
      text(slide,action.join('\n') || 'Agree on the next action.',.68,3.54,12,1.07,18,{valign:'top'});
      text(slide,'Success measure',.68,4.82,12,.3,15,{color:green,bold:true});
      text(slide,measure.join('\n') || 'Choose a measure and a review date.',.68,5.17,12,.74,18,{valign:'top'});
      text(slide,'Proposed lead and deadline   /   '+lead,.68,6.14,9.28,.42,15,{bold:true});
      if (original?.href) text(slide,'Open target page',10.1,6.14,2.55,.42,15,{align:'right',hyperlink:{url:original.href}});
      else if (evidence) text(slide,'Evidence in notes',10.1,6.14,2.55,.42,14,{color:muted,align:'right'});
      if (evidence) slide.addNotes(evidence);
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
      notes(1,'What changed this month',[['Main finding',headline],...findings.map((f,i)=>['Finding '+(i+1),f])]);
      report.sections.forEach(section=>{
        scorecard(section);
        if (section.id==='google') googleSlides(report.updates);
      });
      const funnel=report.sections.find(s=>s.id==='conversion');
      if (report.pages?.length && funnel) {
        const verified=funnel.coverage[0]==='Reported';
        notes(1,'Landing pages by eligible sessions',[
          ['PostHog · Top three pages',verified?'Contact rate uses eligible sessions on each page.':
            'Contact rates are withheld until the team verifies tracking and coverage.'],
          ...report.pages.slice(0,3).map((p,i)=>['Page '+(i+1),p.page+'\n'+number(p.sessions)+' eligible sessions · '+
            number(p.quoteStarts)+' quote starts'+(verified && Number.isFinite(p.rate)?' · '+p.rate.toFixed(2)+'% contact rate':'')])
        ]);
      }
      notes(1,'What the data can tell us',[
        ...report.sections.filter(s=>s.coverage.some(v=>v!=='Reported')).map(s=>[s.name,
          s.coverage.map((c,i)=>c==='Reported'?'':period(report.periods[i])+' — '+c).filter(Boolean).join('   /   ')]),
        ['Business outcomes','Confirm revenue, first-year policy value and four-month persistency with Ben. These figures are unverified.'],
        ['Monthly comparisons','Counts cover calendar months of different lengths. Confirm seasonality, site changes and tracking before attributing a cause.']
      ]);
    }
    if (slot===2 || slot===3) {
      const entry=report.snapshots[slot-2],snapshot=entry?.results[0];
      const metrics=Object.entries(snapshot?.metrics || {}).map(([key,v])=>key+' — '+(Number.isFinite(v)?number(v):'Unavailable')).join('   /   ');
      const detail=snapshot?.issue || (metrics?[snapshot.start===snapshot.end?snapshot.end:snapshot.start+' to '+snapshot.end,
        snapshot.scope,metrics,snapshot.end<report.periods[0].end?'This snapshot ends before month close.':''].filter(Boolean).join('\n'):'No verified snapshot available.');
      notes(slot,slot===2?'Content priorities for next month':'Technical SEO and AI visibility',[
        [entry?.name || (slot===2?'Semrush':'Otterly'),detail],
        ...(slot===2?[['Content decisions','Which pages should we protect, update or create? Agree on the audience, search intent and deliverable for each selected page.'],
          ['Supporting work','Identify any internal links, downloadable resources or videos that would help readers.']]:
          [['Technical checks','Confirm crawl, indexing and site speed findings with the team. No technical audit results are included in this review.'],
          ['AI citations','Which answers need stronger sources? Agree on a page to check and how to track citations.']])
      ]);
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
