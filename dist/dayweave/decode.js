// Decode large read responses off the UI thread. Nothing is persisted here.
self.onmessage=e=>{
 try{self.postMessage({ok:true,value:JSON.parse(e.data)})}
 catch{self.postMessage({ok:false})}
};
