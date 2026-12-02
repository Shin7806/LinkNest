/** No prompt for unconfigured/new users. Never performs backup I/O. */
export function backupPrompt({configured,previouslyConnected,valid}){
 if(!configured||!previouslyConnected)return null;
 return valid?'manual-backup':'reconnect';
}
