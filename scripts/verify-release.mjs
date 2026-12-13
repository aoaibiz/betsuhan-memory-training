import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const base=fileURLToPath(new URL('.',import.meta.url));
const checks=[
 ['verify-training.mjs',{}],
 ['verify-visual-families.mjs',{}],
 ['verify-two-entry-ui.mjs',{}],
 ['verify-assignment-test.mjs',{}],
 ['verify-portrait-review.mjs',{}],

 ['verify-calendar-iq-advanced.mjs',{}],
 ['verify-advanced-field-content.mjs',{}],
 ['verify-radio-advanced.mjs',{}],
 ['verify-memory-hard.mjs',{BROWSERS:'chromium,webkit'}],
 ['verify-calendar-iq-browser.mjs',{}],
 ['verify-retry-browser.mjs',{}],
 ...['chromium','webkit'].map(BROWSER=>['verify-field-missions.mjs',{BROWSER,WIDTHS:'390,1440'}]),
 ...['chromium','webkit'].map(BROWSER=>['verify-radio-voice.mjs',{BROWSER,RADIO_TEST_LEVELS:'4,5'}]),
];
for(const [script,env] of checks){
 console.log('\n=== '+script+(env.BROWSER?' ['+env.BROWSER+']':''));
 const child=spawnSync(process.execPath,[base+script],{stdio:'inherit',env:{...process.env,...env}});
 if(child.error)throw child.error;
 if(child.status!==0)process.exit(child.status??1);
}
console.log('\nPASS: integrated mission release');
