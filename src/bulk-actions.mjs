import {trashVideos} from './annotations.mjs';
import {descendants,moveFolder,removeFolder} from './model.mjs';
export function selectedRoots(state,folders){const selected=new Set(folders);return state.folders.filter(f=>selected.has(f.id)&&!state.folders.some(parent=>selected.has(parent.id)&&parent.id!==f.id&&descendants(state,parent.id).has(f.id))).map(f=>f.id)}
export function bulkMove(state,videos,folders,destination){let next=state;for(const id of selectedRoots(state,folders))next=moveFolder(next,id,destination);const ids=new Set(videos);return {...next,videos:next.videos.map(v=>ids.has(v.id)?{...v,folderId:destination}:v)}}
export function bulkRemove(state,videos,folders){let next=state;for(const id of selectedRoots(state,folders))next=removeFolder(next,id);return trashVideos(next,videos)}
