import React,{useState} from 'react';
import {test,expect,afterEach,vi} from 'vitest';
import {render,screen,cleanup,act,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {LayoutPicker} from '../src/LayoutPicker';
import {HistorySettings} from '../src/HistorySettings';
import {YouTubePlayer} from '../src/Player';
import {useSettingsRoute} from '../src/useSettingsRoute';
import {SettingsPage as SettingsDialog} from '../src/SettingsPage';
import {emptyLibrary,addLinks} from '../src/model.mjs';
afterEach(()=>{cleanup();vi.useRealTimers();delete (window as any).YT;window.history.replaceState(null,'','/')});
test('list layout offers row counts only and changes page capacity without changing grid columns',async()=>{
 function Example(){const [value,setValue]=useState({mode:'list' as const,columns:4,rows:3});return <LayoutPicker label="Videos" value={value} onChange={setValue as any}/>}
 const user=userEvent.setup();render(<Example/>);await user.click(screen.getByRole('button',{name:'Videos: layout size'}));expect(screen.queryByRole('grid')).toBeNull();await user.clear(screen.getByRole('textbox',{name:'Rows per page'}));await user.type(screen.getByRole('textbox',{name:'Rows per page'}),'20');expect((screen.getByLabelText('Rows per page') as HTMLInputElement).value).toBe('20');await user.click(screen.getByRole('button',{name:'More rows'}));expect((screen.getByLabelText('Rows per page') as HTMLInputElement).value).toBe('21');await user.click(screen.getByRole('button',{name:'Fewer rows'}));expect((screen.getByLabelText('Rows per page') as HTMLInputElement).value).toBe('20');
});
test('History notes are accessible dialogs and reset is separate from resume',async()=>{
 const library=addLinks(emptyLibrary(),['https://example.com/a.mp4']).state;Object.assign(library.videos[0],{title:'Morning walk',progress:30,duration:120,progressUpdatedAt:Date.now()});const onPlay=vi.fn(),onReset=vi.fn(),user=userEvent.setup();render(<HistorySettings library={library} onPlay={onPlay} onReset={onReset}/>);
 expect(screen.getByRole('heading',{name:'Today'})).toBeTruthy();expect(screen.queryByText('In progress')).toBeNull();await user.click(screen.getByRole('button',{name:'About saved progress'}));expect(screen.getByRole('dialog',{name:'Note'})).toBeTruthy();expect(screen.getByText(/Saved positions are not total watch time/)).toBeTruthy();await user.click(screen.getByRole('button',{name:'Close dialog'}));await user.click(screen.getByLabelText('Options for Morning walk'));await user.click(await screen.findByRole('menuitem',{name:'Reset playback progress'}));expect(onReset).toHaveBeenCalledWith(library.videos[0].id);expect(onPlay).not.toHaveBeenCalled();
});
test('Settings uses a full page, restores previous location, and supports direct history visits',async()=>{
 window.history.replaceState(null,'','/?collection=example');
 function Example(){const route=useSettingsRoute();return <><button onClick={()=>route.openSettings('history')}>Open settings</button>{route.settingsTab&&<SettingsDialog library={emptyLibrary()} initialTab={route.settingsTab} onTabChange={route.openSettings} onClose={route.closeSettings} commit={async()=>true} tell={()=>{}} onPlayHistory={()=>{}} onResetHistory={()=>{}}/>}</>}
 const user=userEvent.setup();const view=render(<Example/>);await user.click(screen.getByRole('button',{name:'Open settings'}));expect(window.location.pathname).toBe('/library/settings');expect(screen.queryByRole('dialog')).toBeNull();expect(screen.getByRole('heading',{name:'Playback history'})).toBeTruthy();await user.click(screen.getByRole('button',{name:'Back to library'}));expect(window.location.search).toBe('?collection=example');view.unmount();window.history.replaceState(null,'','/settings?tab=history');render(<Example/>);expect(screen.getByRole('heading',{name:'Playback history'})).toBeTruthy();
});
test('YouTube end event records full duration and polling never overwrites completion',async()=>{
 let events:any;let state=1;let instance:any;
 (window as any).YT={Player:class{constructor(_target:any,options:any){events=options.events;instance=this}getDuration(){return 704}getCurrentTime(){return 703}getPlayerState(){return state}destroy(){}}};
 const video=addLinks(emptyLibrary(),['https://youtu.be/ERFeOgqk324']).state.videos[0];const onProgress=vi.fn();render(<YouTubePlayer video={video} onProgress={onProgress} onError={()=>{}}/>);await waitFor(()=>expect(instance).toBeTruthy());vi.useFakeTimers();act(()=>events.onReady());act(()=>{state=0;events.onStateChange({data:0})});expect(onProgress).toHaveBeenLastCalledWith(704,704);act(()=>vi.advanceTimersByTime(1000));expect(onProgress).toHaveBeenLastCalledWith(704,704);
});

test('a direct Settings refresh loads the saved profile before mounting editable fields',async()=>{
 const fake=await import('fake-indexeddb');Object.defineProperty(globalThis,'indexedDB',{configurable:true,value:fake.indexedDB});const {openLibraryDB,writeLibrary}=await import('../src/storage.mjs');const db:any=await openLibraryDB();const library=emptyLibrary();library.profile.name='Saved profile';await writeLibrary(db,library);db.close();window.history.replaceState(null,'','/settings?tab=profile');const {default:App}=await import('../src/App');render(<App/>);await waitFor(()=>expect((screen.getByLabelText('Your name') as HTMLInputElement).value).toBe('Saved profile'),{timeout:20000});
});
