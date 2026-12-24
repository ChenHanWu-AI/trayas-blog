"""Bind a single-user preview to loopback. The first local administrator sets a session password."""
import os
import secrets
import subprocess
import sys
import time

if __name__ == '__main__':
    env=dict(os.environ,TRAYAS_LOCAL_SETUP='1',TRAYAS_ADMIN_USER='admin',
             TRAYAS_BRIDGE=secrets.token_urlsafe(36),TRAYAS_PYTHON=sys.executable)
    env.pop('DEEPSEEK_API_KEY',None)
    children=[]
    try:
        children.append(subprocess.Popen([sys.executable,'-B','-u','scripts/echo/server.py',*sys.argv[1:]],env=env))
        children.append(subprocess.Popen(['node','scripts/echo/dev.mjs'],env=env))
        while all(p.poll() is None for p in children):
            time.sleep(1)
    finally:
        for p in children:
            if p.poll() is None:
                p.terminate()
            p.wait()
