export function playbackHistory(videos,query='') {
 const q=query.trim().toLocaleLowerCase();
 return videos.filter(v=>(v.progress>0||v.progressUpdatedAt>0)&&(!q||[v.title,v.creator||'',v.url].some(text=>text.toLocaleLowerCase().includes(q))))
 .map(video=>{const duration=Number.isFinite(video.duration)?Math.max(0,video.duration):0;const position=Number.isFinite(video.progress)?Math.max(0,duration?Math.min(video.progress,duration):video.progress):0;return {video,position,duration,updatedAt:video.progressUpdatedAt||0,completed:duration>0&&position>=Math.max(duration-1.5,duration*.99)}})
 .sort((a,b)=>b.updatedAt-a.updatedAt||a.video.title.localeCompare(b.video.title));
}

export function recordPlaybackProgress(video,time,duration,now=Date.now()) {
 if(!Number.isFinite(time)||time<0||!Number.isFinite(duration)||duration<0)return video;
 const position=duration>0?Math.min(time,duration):time;
 if(video.progress===position&&video.duration===duration)return video;
 return {...video,progress:position,duration,progressUpdatedAt:now};
}

export function groupPlaybackHistory(entries,now=new Date()) {
 const midnight=new Date(now.getFullYear(),now.getMonth(),now.getDate());
 const yesterday=new Date(midnight);yesterday.setDate(yesterday.getDate()-1);
 const groups=new Map();
 for(const entry of entries){
  const date=entry.updatedAt>0?new Date(entry.updatedAt):null;
  const key=date?`${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`:'unknown';
  let label='Earlier activity';
  if(date){const day=new Date(date.getFullYear(),date.getMonth(),date.getDate());
   if(+day===+midnight)label='Today';else if(+day===+yesterday)label='Yesterday';else {const n=date.getDate(),suffix=n%100>=11&&n%100<=13?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th');label=`${n}${suffix} ${date.toLocaleString('en-GB',{month:'long'})}, ${date.getFullYear()}`;}
  }
  if(!groups.has(key))groups.set(key,{key,label,entries:[]});groups.get(key).entries.push(entry);
 }
 return [...groups.values()];
}
