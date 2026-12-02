import React from 'react';
import {test,expect,vi,afterEach} from 'vitest';
import {render,screen,cleanup,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {AddDialog} from '../src/dialogs';
import {emptyLibrary} from '../src/model.mjs';
vi.mock('../src/providers.mjs',async importOriginal=>({...await importOriginal<any>(),fetchVideoMetadata:vi.fn(async()=>({title:'Preview title',thumbnail:null}))}));
afterEach(cleanup);
test('batch previews allow individual covers, removal and preserve the surviving choice on save',async()=>{const user=userEvent.setup(),library=emptyLibrary();let saved:any;render(<AddDialog library={library} folderId={null} onClose={()=>{}} tell={()=>{}} onDrive={()=>{}} commit={async change=>{saved=change(library);return true}}/>);const input=screen.getByLabelText(/Video link or links/);await user.type(input,'https://example.com/one.mp4');expect(screen.getByRole('button',{name:/Customize video 1/})).toBeTruthy();await user.click(screen.getByRole('button',{name:'forest preset cover'}));await user.type(input,'{Enter}https://example.com/two.mp4');await user.click(screen.getByRole('button',{name:/Customize video 2/}));await user.click(screen.getByRole('button',{name:'lilac preset cover'}));await user.click(screen.getByRole('button',{name:/Customize video 1/}));expect(screen.getByRole('button',{name:'forest preset cover'}).getAttribute('aria-pressed')).toBe('true');await user.click(screen.getByRole('button',{name:'Remove video 2'}));await user.click(screen.getByRole('button',{name:'Save to library'}));await waitFor(()=>expect(saved?.videos.length).toBe(1));expect(saved.videos[0].cover).toBe('forest');expect(saved.videos[0].useProviderThumbnail).toBe(false);});
