import {shiftDate} from './report.js';
import {dayCount} from './dates.js';
export function updateComparisonWindows(update,latest) {
  if (/discover/i.test(update?.name||'')) return {message:'This update affects Google Discover. This report measures web search, so it cannot assess Discover traffic.',phases:[]};
  if (!update?.start) return {message:'Comparison available once rollout begins.',phases:[]};
  if (!latest) return {message:'Waiting for the latest finalized GSC date.',phases:[]};
  if (latest<update.start) return {message:'Finalized GSC data has not reached the rollout start yet.',phases:[]};
  const end=update.end&&update.end<latest?update.end:latest;
  if (dayCount(update.start,end)>366) return {message:'This rollout exceeds the supported 366-day comparison window.',phases:[]};
  const priorEnd=shiftDate(update.start,-1);
  const make=(key,start,end,early)=>({key,start,end,days:dayCount(start,end),early,selection:{mode:'custom',start,end,compare:'custom',priorStart:shiftDate(priorEnd,1-dayCount(start,end)),priorEnd}});
  const phases=[make('during',update.start,end,!update.end||latest<update.end)];
  let message=update.end?'Waiting for finalized data after completion.':'Rollout in progress. After-period comparison starts once Google confirms completion.';
  if(update.end&&latest>update.end){
    const target=shiftDate(update.end,dayCount(update.start,update.end));
    phases.push(make('after',shiftDate(update.end,1),latest<target?latest:target,latest<target));
    message=latest<target?'Early results: the after period is incomplete. Its baseline is shortened to the same number of days.':'All three periods are complete.';
  }else if(update.end&&latest<update.end)message='Google has completed the rollout, but finalized GSC data still covers only part of it.';
  return {phases,message};
}
