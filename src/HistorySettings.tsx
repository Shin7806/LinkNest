import {useMemo,useState} from 'react';
import {Search,Play,History,RotateCcw} from 'lucide-react';
import {ActionMenu} from './Menu';
import {Cover} from './ui';
import {NoteInfo} from './NoteInfo';
import {formatTime} from './model.mjs';
import {playbackHistory,groupPlaybackHistory} from './history.mjs';
import type {Library,Video} from './types';
type Entry={video:Video;position:number;duration:number;updatedAt:number;completed:boolean};
export function HistorySettings({library,onPlay,onReset}:{library:Library;onPlay:(id:string)=>void;onReset:(id:string)=>void}) {
 const [query,setQuery]=useState('');
 const all:Entry[]=useMemo(()=>playbackHistory(library.videos),[library.videos]);
 const entries:Entry[]=useMemo(()=>playbackHistory(library.videos,query),[library.videos,query]);
 const groups:{key:string;label:string;entries:Entry[]}[]=groupPlaybackHistory(entries);
 const seconds=all.reduce((sum,item)=>sum+item.position,0);
 return <section className="history-settings" aria-labelledby="history-title">
  <div className="history-title-row"><h2 id="history-title">Playback history</h2><NoteInfo label="About playback history">Your latest saved position for each video, newest updates first. Choose a video to resume. Some embedded services do not report playback progress.</NoteInfo></div>
  <div className="history-summary"><span><strong>{all.length}</strong> videos</span><span><strong>{formatTime(seconds)}</strong> progress saved <NoteInfo label="About saved progress">Saved positions are not total watch time. Older entries may not have an update timestamp.</NoteInfo></span></div>
  <label className="history-search"><Search size={16}/><input aria-label="Search playback history" placeholder="Search your history…" value={query} onChange={event=>setQuery(event.target.value)}/></label>
  <div className="history-groups">{groups.map(group=><section className="history-day" key={group.key} aria-label={group.label}><h3>{group.label}</h3><div className="history-list">{group.entries.map(({video,position,duration,updatedAt,completed})=><article className="history-card" key={video.id}>
   <button type="button" className="history-resume" onClick={()=>onPlay(video.id)} aria-label={`Resume ${video.title} at ${formatTime(position)}`}>
    <span className="history-thumbnail"><Cover video={video}/><Play size={19} className="history-play"/></span>
    <span className="history-copy"><span className="history-card-heading"><strong>{video.title}</strong></span>
     {duration>0?<progress value={completed?duration:position} max={duration} aria-label={`${video.title} saved playback position`} />:<span className="history-unknown-track" aria-hidden="true"/>}
     <span className="history-time-labels"><span>{formatTime(completed?duration:position)}</span><span>{duration>0?formatTime(duration):'End time unavailable'}</span></span>
     <span className="history-updated">{updatedAt>0?<>{completed?'Completed at':'Updated'} <time dateTime={new Date(updatedAt).toISOString()}>{new Date(updatedAt).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit',hour12:true})}</time></>:'Update time unavailable'}</span>
    </span>
   </button>
   <ActionMenu label={`Options for ${video.title}`} entries={[{label:'Reset playback progress',icon:<RotateCcw size={15}/>,danger:true,onSelect:()=>onReset(video.id)}]}/>
  </article>)}</div></section>)}</div>
  {entries.length===0&&<div className="empty"><History size={24}/><h3>{query?'No history matches this search.':'Nothing played yet'}</h3><p>{query?'Try a video title or creator.':'Playback progress from supported players will appear here automatically.'}</p></div>}
 </section>;
}
