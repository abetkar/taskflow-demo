import test from 'node:test';
import assert from 'node:assert/strict';
import {isStatusConflict} from '../src/services/statusConflict.js';
const count = pending => pending.filter(isStatusConflict).length;
test('409 is a conflict and 404 is not',()=>{
  assert.equal(isStatusConflict({issueStatus:409,issue:'conflict'}),true);
  assert.equal(isStatusConflict({issueStatus:404,issue:'unavailable'}),false);
});
test('pending offline edits do not count',()=>{
  assert.equal(count([{issue:null},{issue:null}]),0);
});
test('legacy records are classified by the previous exact message',()=>{
  assert.equal(isStatusConflict({issue:'Статус змінився в іншій вкладці.'}),true);
  assert.equal(isStatusConflict({issue:'Завдання більше недоступне.'}),false);
  assert.equal(isStatusConflict({issueStatus:404,issue:'Статус змінився в іншій вкладці.'}),false);
});
test('count decreases as two conflicts are accepted',()=>{
  let pending=[{opId:'1',issueStatus:409},{opId:'2',issueStatus:409},{opId:'3',issueStatus:404}];
  assert.equal(count(pending),2);
  pending=pending.filter(e=>e.opId!=='1');
  assert.equal(count(pending),1);
  pending=pending.filter(e=>e.opId!=='2');
  assert.equal(count(pending),0);
  assert.equal(pending.length,1);
});
