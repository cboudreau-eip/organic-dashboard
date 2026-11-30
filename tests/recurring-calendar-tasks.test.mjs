import test from 'node:test';
import assert from 'node:assert/strict';
import {savedAssignmentScope} from '../lib/research/assignment-scope.js';
import {auditProposalPlan} from '../lib/research/proposal-audit.js';
import {calendarReview} from '../lib/research/calendar-review.js';
import {assignmentPresentation} from '../lib/research/proposal-presentation.js';
test('recurring reviews remain operational after edits and do not require article evidence',()=>{
 const task={id:'task1',type:'Recurring task',title:'Otterly review',action:'Review monitored prompts',category:'SEO operations',targetUrl:'',terms:[],verification:'Confirm dates',measure:'Record findings',evidence:{}};
 assert.equal(savedAssignmentScope(task,{action:'Review priority prompts'}).label,'Recurring task');
 const plan={payload:{items:[task,{...task,id:'task2'}]},calendar:{status:'Tentative',dates:{task1:'2027-01-06',task2:'2027-01-13'},locked:[]}};
 const audited=auditProposalPlan(plan,[]);
 assert.equal(audited.qualityAudit.flagged,0);
 assert.equal(calendarReview(audited).ready,true);
 assert.match(assignmentPresentation(task).whyAssignment.sourceScope,/does not run/);
 assert.equal(savedAssignmentScope({type:'New-page proposal',targetUrl:''}).label,'New content');
});
