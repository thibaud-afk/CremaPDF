const crypto=require('node:crypto');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
function createDocuments({fs,path,dialog,win}){
 const documents=new Map();let busy=false;
 async function read(file){const bytes=await fs.readFile(file),documentId=crypto.randomUUID();documents.set(documentId,{file,hash:hash(bytes)});return {documentId,name:path.basename(file),bytes:new Uint8Array(bytes)};}
 async function save({documentId,copy=false,name,bytes}){
  const document=documents.get(documentId);if(!document)throw Error('Rouvrez le PDF avant de l’enregistrer.');
  if(busy)throw Error('Un enregistrement est déjà en cours.');
  if(!(bytes instanceof Uint8Array)||bytes.length>500*1024*1024||Buffer.from(bytes.subarray(0,5)).toString()!=='%PDF-')throw Error('Fichier PDF non valide.');
  busy=true;let temporary;
  try{
   let file=document.file;
   if(copy){const choice=await dialog.showSaveDialog(win,{title:'Enregistrer une copie modifiée',defaultPath:path.join(path.dirname(file),path.basename(name)),filters:[{name:'Document PDF',extensions:['pdf']}]});if(choice.canceled)return false;file=choice.filePath;}
   const same=path.resolve(file).toLowerCase()===path.resolve(document.file).toLowerCase();
   if(same&&hash(await fs.readFile(file))!==document.hash)throw Error('Ce fichier a été modifié par un autre logiciel. Utilisez Enregistrer une copie pour conserver vos ajouts.');
   temporary=path.join(path.dirname(file),'.cremapdf-'+crypto.randomUUID()+'.tmp');
   const handle=await fs.open(temporary,'wx');try{await handle.writeFile(bytes);await handle.sync();}finally{await handle.close();}
   const expected=hash(bytes);if(hash(await fs.readFile(temporary))!==expected)throw Error('La vérification de l’enregistrement a échoué. Le fichier précédent est conservé.');
   // Recheck after writing the temporary file, before replacing the original.
   if(same&&hash(await fs.readFile(file))!==document.hash)throw Error('Ce fichier vient de changer. Utilisez Enregistrer une copie.');
   await fs.rename(temporary,file);temporary=null;
   if(hash(await fs.readFile(file))!==expected)throw Error('Impossible de confirmer le fichier enregistré. Vérifiez le fichier sur le disque.');
   document.file=file;document.hash=expected;return {name:path.basename(file)};
  }finally{if(temporary)await fs.rm(temporary,{force:true}).catch(()=>{});busy=false;}
 }
 return {read,save};
}
module.exports={createDocuments};
