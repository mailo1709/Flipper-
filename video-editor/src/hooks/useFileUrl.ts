import { useEffect, useState } from 'react';
import { fileUrl } from '../storage/files';

export function useFileUrl(path?: string) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let on = true;
    if (!path) { setUrl(undefined); return; }
    fileUrl(path).then((u) => on && setUrl(u)).catch(() => on && setUrl(undefined));
    return () => { on = false; };
  }, [path]);
  return url;
}
