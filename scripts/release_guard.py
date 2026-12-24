"""Local release hygiene. Report filenames only. Never print matching contents."""
import re,sys,subprocess
from pathlib import Path

private=re.compile(rb'(?:sk-[A-Za-z0-9_.-]{24,}|github_pat_[\w]{30,}|ghp_[a-zA-Z0-9]{30,}|-----BEGIN [\w ]*PRIVATE KEY-----|(?i:password|api_key|access_token)\s*[:=]\s*["\x27][A-Za-z0-9_.+-]{12,}["\x27])')
def audit(files,dist,stage=None):
    bad=[]
    for p in files:
        if stage is not None:
            b=stage[p]
        else:
            if not p.exists() and not p.is_symlink():continue
            if p.is_symlink() or not p.is_file():
                bad.append(str(p));continue
            b=p.read_bytes()
        if (private.search(b) or p.name.startswith('.env') or p.suffix.lower() in {'.sqlite','.sqlite3','.db','.key','.pem','.bundle','.pfx','.onnx','.safetensors'}
            or (dist and (p.name=='admin.html' or any(x in p.parts for x in ['admin','stats']) or any(s in b for s in (b'TRAYAS_ADMIN_PASSWORD',b'TRAYAS_BRIDGE',b'dashboard.sqlite3'))))
            or (not dist and (p.name in ['BingSiteAuth.xml','site.json'] or re.search(rb'(?i)[a-z]:[\\/](?:users|deepseekworkplace)[\\/]|@qq\.com',b)))):
            bad.append(str(p))
    if bad:sys.exit('Review blocked paths:\n'+'\n'.join(bad))
    print('Release guard passed:',len(files),'files')


if __name__=='__main__':
    if sys.argv[1:]==['dist']:
        files=[p for p in Path('dist').rglob('*') if p.is_file() or p.is_symlink()]
        if not Path('dist/index.html').is_file():sys.exit('Missing build')
        audit(files,True)
    elif sys.argv[1:]==['index']:
        entries=subprocess.check_output(['git','ls-files','-s','-z']).split(bytes([0]))
        blobs={}
        for item in filter(None,entries):
            header,name=item.split(b'\t',1)
            mode,oid,number=header.split()
            if number!=b'0' or mode not in (b'100644',b'100755'):sys.exit('Review non-regular index entry')
            blobs[Path(name.decode())]=oid
        batch=subprocess.check_output(['git','cat-file','--batch'],input=b'\n'.join(blobs.values())+b'\n')
        offset=0
        for path,oid in blobs.items():
            end=batch.index(b'\n',offset)
            actual,kind,size=batch[offset:end].split()
            if actual!=oid or kind!=b'blob':sys.exit('Index mismatch')
            offset=end+1
            blobs[path]=batch[offset:offset+int(size)]
            offset+=int(size)+1
        audit(list(blobs),False,blobs)
    elif not sys.argv[1:]:
        names=subprocess.check_output(['git','ls-files','-co','--exclude-standard','-z']).decode().strip('\0')
        audit([Path(n) for n in names.split('\0')],False)
    else:sys.exit('Expected no arguments, index or dist')
