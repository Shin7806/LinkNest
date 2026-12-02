import {useState} from 'react';
import {Info,StickyNote} from 'lucide-react';
import {Modal} from './ui';
export function NoteInfo({label,children}:{label:string;children:React.ReactNode}){
 const [open,setOpen]=useState(false);
 return <><button type="button" className="note-info-button" aria-label={label} onClick={()=>setOpen(true)}><Info size={16}/></button>{open&&<Modal title="Note" titleIcon={<StickyNote size={19}/>} className="note-dialog" onClose={()=>setOpen(false)}><p className="note-body">{children}</p></Modal>}</>;
}
