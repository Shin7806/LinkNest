import {CheckCircle2} from "lucide-react";
import {toast,Toaster} from "sonner";
import type {Notice} from "./types";

export function notify(notice:Notice) {
  if(!notice)return;
  toast(notice.text,{
    duration:notice.action?10000:5500,
    action:notice.action?{label:notice.label || "View",onClick:()=>notice.action?.()}:undefined,
    icon:<CheckCircle2 size={18} aria-hidden="true"/>,
  });
}
export function Notifications({theme}:{theme:"dark"|"light"|"system"}) {
  return <Toaster theme={theme} position="top-center" closeButton visibleToasts={3} gap={10}
    hotkey={["altKey","KeyN"]} containerAriaLabel="Library notifications" customAriaLabel="Library notification"
    toastOptions={{className:"library-notice",closeButtonAriaLabel:"Dismiss message",classNames:{actionButton:"notice-action"}}}/>;
}
