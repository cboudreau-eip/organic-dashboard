// Least-squares fit over observed intervals. Nulls stay missing, never zero.
export function metricTrend(values) {
 const points=values.flatMap((value,index)=>Number.isFinite(value)?[{x:index,y:value}]:[]);
 if(points.length<3)return null;
 const n=points.length,meanX=points.reduce((sum,p)=>sum+p.x,0)/n,meanY=points.reduce((sum,p)=>sum+p.y,0)/n;
 const denominator=points.reduce((sum,p)=>sum+(p.x-meanX)**2,0);
 if(!denominator)return null;
 const slope=points.reduce((sum,p)=>sum+(p.x-meanX)*(p.y-meanY),0)/denominator;
 const first=points[0].x,last=points[n-1].x;
 return {first,last,start:meanY+slope*(first-meanX),end:meanY+slope*(last-meanX),slope};
}
