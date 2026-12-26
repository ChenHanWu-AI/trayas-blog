"""Build a trusted, private site outside both the core repository and the content directory."""
import json, os, shutil, subprocess, sys, hashlib
from pathlib import Path

CORE = Path(__file__).resolve().parents[1]


def run(profile, destination):
    profile, destination = profile.resolve(), destination.resolve()
    if any(a.is_relative_to(b) for a in (profile,destination,CORE) for b in (profile,destination,CORE) if a!=b) or len({profile,destination,CORE})<3:
        raise ValueError('Use three disjoint directories')
    site=json.loads((profile/'site.json').read_text('utf8'))
    allowed={'name','url','author','authorEn','organization','logo','zh','en','comments','analytics','webmcp'}
    if set(site)-allowed or not isinstance(site.get('logo'),str) or not all(isinstance(site.get(k),str) and site[k] for k in ('name','url','author','zh','en')):
        raise ValueError('Invalid site profile')
    for key in ('comments','analytics','webmcp'):
        if type(site.get(key)) is not bool: raise ValueError(key)
    if any(p.is_symlink() for p in profile.rglob('*')):raise ValueError('Use regular profile files')
    destination.mkdir(parents=True,exist_ok=False)
    for file in ('package.json','package-lock.json','astro.config.mjs','tsconfig.json'):
        shutil.copy2(CORE/file,destination/file)
    for name in ('src','scripts'):
        shutil.copytree(CORE/name,destination/name,ignore=lambda path,files:
            ['__pycache__','content'] if Path(path)==CORE/'src' else ['__pycache__','solutions','series'] if Path(path)==CORE/'src/data' else ['__pycache__'])
    template=(CORE/'site.config.mjs').read_text('utf8')
    (destination/'site.config.mjs').write_text('export const config = '+json.dumps(site,ensure_ascii=False)+';\n'+template[template.index('const origin ='):],encoding='utf8')
    shutil.copytree(CORE/'packages/mcp-server',destination/'packages/mcp-server',ignore=shutil.ignore_patterns('node_modules','.env*','*.log'))
    for name in ('content','data/solutions','data/series'):
        source=profile/name
        if source.exists(): shutil.copytree(source,destination/'src'/name)
        else: (destination/'src'/name).mkdir(parents=True)
    for name in ('tag-pairs.json','solution-taxonomy.yaml','claude-code-series.ts'):
        if (profile/'data'/name).exists():shutil.copy2(profile/'data'/name,destination/'src/data'/name)
    for lang in ('','en/'):
        for page in ('about','privacy','contribute'):
            name=lang+page+'.astro'
            if (profile/'pages'/name).exists():shutil.copy2(profile/'pages'/name,destination/'src/pages'/name)
    for f in (profile/'assets').rglob('*'):
        if not f.is_file():continue
        path=f.relative_to(profile/'assets')
        if f.suffix.lower() not in {'.png','.jpg','.jpeg','.gif','.ico','.svg','.webp','.avif','.woff','.woff2','.ttf'} or f.resolve()!=f or any(x.startswith('.') for x in path.parts):
            raise ValueError('Unexpected public asset type: '+f.suffix)
        target=destination/'public'/path
        target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copy2(f,target)
    verify=profile/'verification'/'BingSiteAuth.xml'
    if verify.is_file():shutil.copy2(verify,destination/'public'/verify.name)
    for file in ('src','public','scripts'):
        if not (destination/file).is_dir():raise ValueError(file)
    npm=shutil.which('npm.cmd' if os.name=='nt' else 'npm')
    def check(cmd): subprocess.run(cmd,cwd=destination,check=True,env={**os.environ,'ASTRO_TELEMETRY_DISABLED':'1'})
    check([npm,'ci','--offline','--no-audit','--no-fund'])
    check([npm,'run','build'])
    for script in ['check_sitemap.mjs','check.mjs']:check(['node','scripts/'+script])
    if site['comments']:check([sys.executable,'-B','scripts/check_readers.py'])
    check([sys.executable,'-B','scripts/release_guard.py','dist'])
    revision=subprocess.check_output(['git','rev-parse','HEAD'],cwd=CORE,text=True).strip()
    dirty=bool(subprocess.check_output(['git','status','--porcelain'],cwd=CORE))
    source_digest=hashlib.sha256()
    tracked=subprocess.check_output(['git','ls-files','-co','--exclude-standard','-z'],cwd=CORE).decode().strip(chr(0))
    for name in sorted(tracked.split(chr(0))):
        p=CORE/name
        if p.is_file():
            source_digest.update(name.encode()+bytes([0])+hashlib.sha256(p.read_bytes()).digest())
    receipt={'base':revision,'dirty':dirty,'source_sha256':source_digest.hexdigest(),'files':{p.relative_to(destination).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for root in ['dist','scripts','src','public','packages'] for p in (destination/root).rglob('*') if p.is_file()}}
    for name in ['package.json','package-lock.json','astro.config.mjs','site.config.mjs','tsconfig.json']:
        receipt['files'][name]=hashlib.sha256((destination/name).read_bytes()).hexdigest()
    (destination/'receipt.json').write_text(json.dumps(receipt,indent=2),encoding='utf8')
    print('Verified isolated output',destination)


if __name__=='__main__':
    if len(sys.argv)!=3:sys.exit('Usage: python scripts/build_profile.py PROFILE NEW_DIRECTORY')
    run(Path(sys.argv[1]),Path(sys.argv[2]))
