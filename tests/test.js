
const assert=require('assert');const a=require('../app.js');let n=0;const t=(name,fn)=>{fn();n++;console.log('ok -',name);};
const sample=[{cat:'road',area:'Matuail',desc:'big pothole',status:'pending'},{cat:'water',area:'Jatrabari',desc:'no water',status:'resolved'}];
t('duplicate detected',()=>assert.ok(a.isDuplicate(sample,'road','  matuail ')));
t('resolved is not duplicate',()=>assert.ok(!a.isDuplicate(sample,'water','Jatrabari')));
t('filter by query',()=>assert.strictEqual(a.filterReports(sample,'pothole','all').length,1));
t('filter by status',()=>assert.strictEqual(a.filterReports(sample,'','resolved').length,1));
t('stats',()=>assert.deepStrictEqual(a.stats(sample),{total:2,pending:1,progress:0,resolved:1}));
t('next status caps at resolved',()=>{assert.strictEqual(a.nextStatus('pending'),'progress');assert.strictEqual(a.nextStatus('resolved'),'resolved');});
t('valid report',()=>{assert.ok(a.validReport('road','Matuail','big pothole here'));assert.ok(!a.validReport('road','Ma','x'));});
console.log(n+' tests passed');
