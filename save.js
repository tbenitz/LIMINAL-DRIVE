const database=new Promise((resolve,reject)=>{
 const request=indexedDB.open('liminal-drive-v1',1)
 request.onerror=()=>reject(request.error)
 request.onupgradeneeded=()=>request.result.createObjectStore('road')
 request.onsuccess=()=>resolve(request.result)
})
export async function storage(key,data){
 let db=await database
 return new Promise((resolve,reject)=>{
  const t=db.transaction('road',data?'readwrite':'readonly'),table=t.objectStore('road')
  const r=data?table.put(data,key):table.get(key)
  t.oncomplete=()=>resolve(r.result);t.onabort=t.onerror=()=>reject(t.error)
 })
}
