import os, sys, runpy
def _mk(_orig):
    def _launch(self, *a, **kw):
        kw.setdefault('executable_path', os.environ.get('PW_CHROMIUM', '/tmp/chromium'))
        kw.setdefault('args', ['--no-sandbox','--disable-setuid-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist'])
        return _orig(self, *a, **kw)
    return _launch
try:
    from playwright.sync_api._generated import BrowserType as S
    S.launch = _mk(S.launch)
except Exception as e:
    print('sync patch fail', e)
try:
    from playwright.async_api._generated import BrowserType as A
    A.launch = _mk(A.launch)
except Exception as e:
    print('async patch fail', e)
sys.argv[0] = 'render.py'
runpy.run_path('/home/user/Top1/.agents/skills/huashu-art-motion/scripts/engine/render.py', run_name='__main__')
