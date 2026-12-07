import fs from 'node:fs/promises';
const [server,page,art,map]=await Promise.all([
  fs.readFile('worker/server.mjs','utf8'),fs.readFile('worker/index.html','utf8'),
  fs.readFile('worker/art.webp','base64'),fs.readFile('worker/map.webp','base64')
]);
const covers=Object.fromEntries(await Promise.all(
  ['islands','lavender','tidal','lighthouse'].map(async name=>{
    const filename='cover-'+name+'.webp';
    return ['/'+filename,await fs.readFile('worker/'+filename,'base64')];
  })
));
const qrSources=await Promise.all((await fs.readdir('worker/qr-vendor')).filter(name=>name.endsWith('.js')).map(async name=>
  JSON.stringify('./'+name.slice(0,-3))+':(module,require)=>{\n'+await fs.readFile('worker/qr-vendor/'+name,'utf8')+'\n}'
));
const qrBundle='\nconst qrModules={'+qrSources.join(',')+'};\n';
const demoArt=await fs.readFile('worker/demo-pomfret.webp','base64');
await fs.mkdir('dist/server',{recursive:true});
await fs.writeFile('dist/server/index.js',server+'\nconst page='+JSON.stringify(page)+';\nconst artBytes='+JSON.stringify(art)+';\nconst mapBytes='+JSON.stringify(map)+';\nconst coverBytes='+JSON.stringify(covers)+';\nconst demoArtBytes='+JSON.stringify(demoArt)+';\n'+qrBundle+'\nconst sourceArchive='+JSON.stringify('')+';\n');
