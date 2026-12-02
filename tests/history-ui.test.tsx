import React from 'react';
import {test,expect,afterEach,vi} from 'vitest';
import {render,screen,cleanup} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {HistorySettings} from '../src/HistorySettings';
import {addLinks,emptyLibrary} from '../src/model.mjs';
afterEach(cleanup);
test('history exposes saved times, resumes a chosen video, and searches',async()=>{
 const library=addLinks(emptyLibrary(),['https://example.com/a.mp4']).state;
 const video=library.videos[0];Object.assign(video,{title:'Morning walk',progress:30,duration:120,progressUpdatedAt:Date.now()-1000});
 const onPlay=vi.fn();const user=userEvent.setup();render(<HistorySettings library={library} onPlay={onPlay} onReset={()=>{}}/>);
 expect(screen.getByRole('progressbar').getAttribute('value')).toBe('30');
 expect(screen.getAllByText('0:30').length).toBe(2);expect(screen.getByText('2:00')).toBeTruthy();expect(document.querySelector('time')?.getAttribute('datetime')).toBeTruthy();
 await user.click(screen.getByRole('button',{name:'Resume Morning walk at 0:30'}));expect(onPlay).toHaveBeenCalledWith(video.id);
 await user.type(screen.getByRole('textbox',{name:'Search playback history'}),'unmatched');expect(screen.getByText('No history matches this search.')).toBeTruthy();
});
test('legacy history does not invent update dates or unknown-duration percentages',()=>{
 const library=addLinks(emptyLibrary(),['https://example.com/a.mp4']).state;Object.assign(library.videos[0],{progress:30,duration:0});
 render(<HistorySettings library={library} onPlay={()=>{}} onReset={()=>{}}/>);expect(screen.getByText('Update time unavailable')).toBeTruthy();expect(screen.queryByRole('progressbar')).toBeNull();expect(screen.getByText('End time unavailable')).toBeTruthy();
});
