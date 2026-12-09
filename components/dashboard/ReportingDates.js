import {createElement as h} from 'react';
// Present only the dates returned by each source. Never infer completeness from a range.
export function reportRange(start,end) {
  if(!start || !end) return 'Unavailable';
  return start === end ? start : start+' – '+end;
}
export default function ReportingDates({source,start,end,priorStart,priorEnd,comparison='No comparison selected',coverage='Coverage not supplied',timezone, note}) {
 const fields=[['Reporting period',reportRange(start,end)],['Comparison period',priorStart||priorEnd?reportRange(priorStart,priorEnd):comparison],['Data coverage',coverage]];
 return h('section',{className:'reporting-dates','aria-label':source+' reporting dates'},
  h('div',{className:'reporting-dates-heading'},h('strong',null,source),timezone&&h('span',null,timezone)),
  h('dl',null,...fields.map(([label,value])=>h('div',{key:label},h('dt',null,label),h('dd',null,value)))),
  note&&h('p',{className:'reporting-dates-note'},note));
}
