import React,{useState} from 'react';
import {test,expect,afterEach,vi} from 'vitest';
import {render,screen,cleanup,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {SettingsPage as SettingsDialog} from '../src/SettingsPage';
import {CustomAccent} from '../src/CustomAccent';
import {Dashboard} from '../src/Dashboard';
import {emptyLibrary} from '../src/model.mjs';
afterEach(()=>{cleanup();delete (window as any).EyeDropper});
test('Settings category dropdown shows only the chosen section and profile removal is saved',async()=>{
 const library=emptyLibrary();library.profile.name='Robin';library.profile.avatar='data:image/png;base64,AA==';const saved=vi.fn(),user=userEvent.setup();render(<SettingsDialog library={library} onClose={()=>{}} onPlayHistory={()=>{}} onResetHistory={()=>{}} commit={async change=>{saved(change(library));return true}} tell={()=>{}}/>);
 const chooser=screen.getByRole('combobox',{name:'Settings category'});expect(chooser.textContent).toContain('Profile');await user.click(screen.getByRole('button',{name:'Remove'}));await user.click(screen.getByRole('button',{name:'Save profile'}));expect(saved.mock.calls[0][0].profile.avatar).toBeNull();expect(screen.queryByText('Stored on this device.')).toBeNull();await user.click(chooser);await user.click(screen.getByRole('option',{name:'History'}));expect(screen.getByRole('heading',{name:'Playback history'})).toBeTruthy();expect(screen.queryByLabelText('Your name')).toBeNull();
});
test('custom accent accepts HEX, samples a screen color, and commits only when applied',async()=>{
 const library=emptyLibrary(),commit=vi.fn(async()=>true),user=userEvent.setup();(window as any).EyeDropper=class{open(){return Promise.resolve({sRGBHex:'#22aa88'})}};
 render(<CustomAccent library={library} commit={commit}/>);await user.click(screen.getByRole('button',{name:'Edit custom accent'}));const input=screen.getByRole('textbox',{name:'Custom accent hex'});await user.clear(input);await user.type(input,'#8763D0');expect(commit).not.toHaveBeenCalled();await user.click(screen.getByRole('button',{name:'Pick a color from the screen'}));await waitFor(()=>expect((input as HTMLInputElement).value).toBe('#22AA88'));await user.click(screen.getByRole('button',{name:'Use this color'}));expect(commit).toHaveBeenCalledOnce();expect(commit.mock.calls[0][0](library).settings.customAccent).toBe('#22aa88');
});
test('Home presents a personalized greeting without library count cards',()=>{const library=emptyLibrary();library.profile.name='Robin';render(<Dashboard library={library}/>);expect(screen.getByRole('heading',{name:/Good (morning|afternoon|evening), Robin/})).toBeTruthy();expect(screen.queryByText('Videos')).toBeNull();expect(screen.queryByText('Folders')).toBeNull();});

test('Custom selection applies independently of opening the color editor',async()=>{
 function Example(){const [library,setLibrary]=useState(emptyLibrary());return <CustomAccent library={library} commit={async change=>{setLibrary(change(library));return true}}/>}
 const user=userEvent.setup();render(<Example/>);await user.click(screen.getByRole('button',{name:'Custom',exact:true}));expect(screen.getByRole('button',{name:'Custom',exact:true}).getAttribute('aria-pressed')).toBe('true');expect(screen.queryByRole('textbox',{name:'Custom accent hex'})).toBeNull();await user.click(screen.getByRole('button',{name:'Edit custom accent'}));expect(screen.getByRole('textbox',{name:'Custom accent hex'})).toBeTruthy();
});
