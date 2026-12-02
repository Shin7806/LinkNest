import {test, afterEach} from 'vitest';
import assert from 'node:assert/strict';
import React, {useState} from 'react';
import {render, screen, cleanup, waitFor, act} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {Modal} from '../src/ui';
import {LayoutPicker} from '../src/LayoutPicker';
import {Select} from '../src/Select';
import {NavigationPanel} from '../src/NavigationPanel';
import {Notifications, notify} from '../src/Notifications';
import {toast} from 'sonner';

// assert.equal on DOM nodes prints the whole JSDOM window when it fails, which runs out of memory
// and hides the real result. Compare identity as a boolean and describe the focused element instead.
const focused = (element:Element) => assert.ok(document.activeElement === element, `Focus is on ${document.activeElement?.outerHTML.slice(0,160)}`);
afterEach(() => {toast.dismiss(); cleanup();});

test('modal describes itself, focuses its field, traps Tab and returns focus on Escape', async () => {
  function Example() {
    const [open,setOpen] = useState(false);
    return <><button onClick={()=>setOpen(true)}>Edit link</button>{open && <Modal title="Link editor" description="Update your saved link." onClose={()=>setOpen(false)}><input aria-label="Title" data-autofocus/><button>Save link</button></Modal>}</>;
  }
  const user=userEvent.setup(); render(<Example/>);
  await user.click(screen.getByText('Edit link'));
  const dialog=screen.getByRole('dialog', {name:'Link editor'});
  assert.equal(dialog.getAttribute('aria-describedby') !== null, true);
  await waitFor(()=>focused(screen.getByLabelText('Title')));
  await user.tab(); focused(screen.getByText('Save link'));
  await user.tab(); await waitFor(()=>focused(screen.getByLabelText('Close dialog')));
  await user.keyboard('{Escape}');
  await waitFor(()=>assert.ok(!screen.queryByRole('dialog')));
  await waitFor(()=>focused(screen.getByText('Edit link')));
});

test('Escape closes the nested select before closing its dialog', async () => {
  function Example(){const [open,setOpen]=useState(true);return open?<Modal title="Move video" onClose={()=>setOpen(false)}><Select value="a" onChange={()=>{}} label="Folder" options={[{value:'a',label:'A'},{value:'b',label:'B'}]}/></Modal>:null;}
  const user=userEvent.setup();render(<Example/>);
  await user.click(screen.getByRole('combobox'));
  await user.keyboard('{ArrowDown}{Escape}');
  assert.ok(screen.getByRole('dialog'));
  assert.ok(!screen.queryByRole('listbox'));
  await user.keyboard('{Escape}');
  await waitFor(()=>assert.ok(!screen.queryByRole('dialog')));
});

test('layout pointer preview retains a keyboard tab stop and keyboard selection', async () => {
  let selected:any;
  const user=userEvent.setup();render(<LayoutPicker label="Videos" value={{mode:'grid',columns:3,rows:3}} onChange={value=>{selected=value;}}/>);
  await user.click(screen.getByLabelText('Videos: layout size'));
  const active=screen.getByLabelText('3 columns by 3 rows');
  await waitFor(()=>focused(active));
  await user.hover(screen.getByLabelText('5 columns by 5 rows'));
  assert.equal(active.tabIndex,0,'Pointer hover must not remove focused cell from tab order');
  await user.keyboard('{ArrowRight}{Enter}');
  assert.deepEqual(selected,{mode:'grid',columns:4,rows:3});
  focused(screen.getByLabelText('Videos: layout size'));
});

test('mobile navigation isolates background, handles Escape and returns to opener', async () => {
  function Example(){const [open,setOpen]=useState(false);return <><main><button className="mobile-menu" onClick={()=>setOpen(true)}>Open navigation</button><a href="#library">Background</a></main><NavigationPanel open={open} onClose={()=>setOpen(false)}><button onClick={()=>setOpen(false)}>Close navigation</button><button>Favorites</button></NavigationPanel></>;}
  const user=userEvent.setup();render(<Example/>);
  await user.click(screen.getByText('Open navigation'));
  const dialog=screen.getByRole('dialog',{name:'Library navigation'});
  await waitFor(()=>assert.ok(dialog.contains(document.activeElement)));
  await user.tab({shift:true});await waitFor(()=>assert.ok(dialog.contains(document.activeElement)));
  await user.keyboard('{Escape}');
  await waitFor(()=>assert.ok(!screen.queryByRole('dialog')));
  await waitFor(()=>focused(screen.getByText('Open navigation')));
});

test('notifications stack, keep their actions, and dismiss independently', async () => {
  const user=userEvent.setup();render(<Notifications theme="dark"/>);
  let undone=false;
  act(()=>{notify({text:'Added favorite',label:'Undo',action:()=>{undone=true;}});notify({text:'Profile saved'});});
  await screen.findByText('Added favorite');await screen.findByText('Profile saved');
  await user.click(screen.getByText('Undo'));
  assert.equal(undone,true);
  assert.ok(screen.getByText('Profile saved'));
});
