import React,{useState} from 'react';import {test,expect,afterEach} from 'vitest';import {render,screen,cleanup} from '@testing-library/react';import userEvent from '@testing-library/user-event';import {Modal} from '../src/ui';
const original=Object.getOwnPropertyDescriptor(document,'fullscreenElement');
afterEach(()=>{cleanup();if(original)Object.defineProperty(document,'fullscreenElement',original);else delete (document as any).fullscreenElement});
test('normal browser null fullscreenElement renders dialogs and leaves actions usable after closing',async()=>{
 Object.defineProperty(document,'fullscreenElement',{configurable:true,value:null});
 function Example(){const [name,setName]=useState('');return <><button onClick={()=>setName('Add link')}>Add link</button><button onClick={()=>setName('Settings')}>Settings</button>{name&&<Modal title={name} onClose={()=>setName('')}><input aria-label="Dialog field"/></Modal>}</>}
 const user=userEvent.setup();render(<Example/>);await user.click(screen.getByRole('button',{name:'Add link'}));expect(screen.queryByRole('dialog',{name:'Add link'})).not.toBeNull();await user.click(screen.getByRole('button',{name:'Close dialog'}));await user.click(screen.getByRole('button',{name:'Settings'}));expect(screen.queryByRole('dialog',{name:'Settings'})).not.toBeNull();
});
