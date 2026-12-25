import {execFileSync} from 'node:child_process';import fs from 'node:fs';
for(const dir of ['public','server','api','scripts','tests'])for(const name of fs.readdirSync(dir)){if(/\.(m?js)$/.test(name))execFileSync(process.execPath,['--check',`${dir}/${name}`],{stdio:'inherit'});}
console.log('Syntax checks passed.');
