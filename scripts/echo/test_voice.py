"""Drive the real VAD, task loop and navigation with deterministic microphone frames."""
import os
import json
from playwright.sync_api import sync_playwright, expect
from test_browser import BASE, API, action, assert_turn, received

DEVICES = """() => {
  window.opens = window.stops = 0;
  navigator.permissions.query = async () => ({state: sessionStorage.block ? 'prompt':'granted'});
  navigator.mediaDevices.getUserMedia = async () => {
    window.opens++;
    const track = {stop(){window.stops++}};
    return {getTracks:()=>[track],getAudioTracks:()=>[track]};
  };
  window.AudioContext = class {
    state='running';
    resume(){return Promise.resolve()}
    close(){this.state='closed';return Promise.resolve()}
    createMediaStreamSource(){return {connect(){}}}
    createScriptProcessor(){return window.processor={connect(){}}}
  };
  window.say = () => {
    for(let i=0;i<19;i++)
      processor.onaudioprocess({inputBuffer:{getChannelData:()=>new Float32Array(1024).fill(i<5?.08:0)}});
  };
  const real=window.fetch;
  window.fetch=async (...args)=>{
    const r=await real(...args);
    if(window.holdVoice && String(args[0]).endsWith('/voice')){
      window.holdVoice=false;
      await new Promise(resolve=>window.releaseVoice=resolve);
    }
    if(window.delay && String(args[0]).endsWith('/turn')){
      window.delay=false;
      await new Promise(resolve=>window.finish=resolve);
    }
    return r;
  };
}"""


def exercise(browser):
    page=browser.new_page()
    page.set_default_timeout(12000)
    page.add_init_script('('+DEVICES+')()')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    turns=[]
    spoken=[]
    replies=[]
    def fixture(route):
        req=route.request
        headers={'Access-Control-Allow-Origin':BASE,'Access-Control-Allow-Headers':'content-type,x-echo-scene,x-echo-hints','Access-Control-Allow-Methods':'POST'}
        if req.method=='OPTIONS':return route.fulfill(status=204,headers=headers)
        if req.url.endswith('/status'):data=dict(voice=True,model=True)
        elif req.url.endswith('/voice'):
            assert len(req.post_data_buffer)>10000
            from urllib.parse import unquote
            hints = unquote(req.headers['x-echo-hints']).split(',')
            assert len(set(hints)) == len(hints)
            assert hints[:2]==['Echo','艾可'] and 'Harness' in hints
            assert all(0 < len(term) <= 64 for term in hints)
            sentence=spoken.pop(0)
            data=dict(text=sentence,score=.001 if sentence.startswith(('Echo','艾可')) else .99)
        else:
            turns.append(received(req.post_data_json))
            data=replies.pop(0)
            if callable(data):
                data=data(json.loads(turns[-1]['messages'][1]['content'])['view'])
        route.fulfill(json=data,headers=headers)
    page.route(API+'/**',fixture)
    page.goto(BASE+'/')
    toggle=page.locator('.echo-toggle')
    mic=page.locator('#echo-listen')
    out=page.locator('#echo-local output')
    toggle.click()
    expect(mic).to_contain_text('正在听')
    spoken.extend(['Echoes in the room','Echo，调一下画面'])
    page.evaluate('say()')
    expect(out).to_contain_text('忽略')
    assert not turns
    def edit_visible(turn):
        return any(t['function']['name']=='edit_view' for t in turn['tools'])
    dark=action('edit_view',revision=0,changes=[dict(target='page',style=dict(backgroundColor='#121417'))])
    bg=page.evaluate('getComputedStyle(document.body).backgroundColor')
    spoken.insert(0,'改成深灰底')
    replies.append(dark)
    page.evaluate('say()')
    expect(out).to_contain_text('用“Echo”')
    assert not edit_visible(turns[-1])
    assert 'regions' not in json.loads(turns[-1]['messages'][1]['content'])['view']
    assert page.evaluate('getComputedStyle(document.body).backgroundColor')==bg
    for phrase,enabled in [('爱可，加粗',False),('艾可，请加粗',True)]:
        start = len(turns)
        spoken.insert(0,phrase)
        replies.append(dict(content=phrase))
        page.evaluate('say()')
        expect(out).to_have_text(phrase)
        assert edit_visible(turns[-1])==enabled
        assert len(turns) == start + 1
        assert_turn(turns[-1], phrase, edit=enabled)
    spoken.insert(0,'再帮我改一下')
    replies.append(dict(content='Echo：已去掉粗体。'))
    page.evaluate('say()')
    expect(out).to_contain_text('未编辑')
    out.evaluate("el=>el.textContent=''")
    spoken.insert(0,'改一下颜色')
    replies.append(dict(content='Echo 已把选中的句子改成红色。'))
    page.evaluate('say()')
    expect(out).to_contain_text('未编辑')
    assert page.evaluate("getComputedStyle(document.body).backgroundColor")==bg
    assert not edit_visible(turns[-1])
    spoken.insert(0,'Echo，我该怎么调暗背景？')
    replies.append(dict(content='可以说 Echo，请调暗背景'))
    page.evaluate('say()')
    expect(out).to_have_text('可以说 Echo，请调暗背景')
    assert edit_visible(turns[-1]) and page.evaluate('getComputedStyle(document.body).backgroundColor')==bg
    print('PASS E03 high score cannot edit, E05 addressed explanation fixture')
    replies.extend([action('edit_view',revision=0,changes=[dict(target='page',style=dict(backgroundColor='#121417'))]),dict(content='edited')])
    page.evaluate('say()')
    expect(out).to_have_text('edited')
    assert all(edit_visible(t) for t in turns[-2:])
    assert page.evaluate("getComputedStyle(document.body).backgroundColor")=='rgb(18, 20, 23)'
    page.locator('.echo-restore button').last.click()
    spoken.extend(['Echo，改成深色','再改个颜色'])
    replies.extend([action('edit_view',revision=2,changes=[dict(target='page',style=dict(backgroundColor='#121417'))]),
                    dict(content='first edit'),
                    action('edit_view',revision=3,changes=[dict(target='page',style=dict(backgroundColor='#ffddaa'))])])
    page.evaluate('window.finish=null;delay=true;say();say()')
    page.wait_for_function('()=>!!window.finish')
    expect(mic).to_contain_text('排队 1')
    page.evaluate('finish()')
    expect(out).to_contain_text('用“Echo”')
    assert [edit_visible(x) for x in turns[-3:]]==[True,True,False]
    assert page.evaluate("getComputedStyle(document.body).backgroundColor")=='rgb(18, 20, 23)'
    page.locator('.echo-restore button').last.click()
    assert page.evaluate('getComputedStyle(document.body).backgroundColor')==bg
    spoken.append('搜一下 Harness')
    replies.extend([action('open_search',query='Harness'),dict(content='found')])
    page.evaluate('say()')
    expect(out).to_have_text('found')
    assert all(not edit_visible(t) for t in turns[-2:])
    expect(page.locator('#search-modal')).to_be_visible()
    page.keyboard.press('Escape')
    expect(page.locator('#search-modal')).to_be_hidden()
    print('PASS E04 addressed edit, E06 queued permission isolation, E08 ordinary search')
    turns.clear()
    spoken.extend(['讲一下','再举个例子'])
    replies.extend([dict(content='first'),dict(content='second')])
    page.evaluate('delay=true;say();say()')
    page.wait_for_function('()=>!!window.finish')
    expect(mic).to_contain_text('排队 1')
    assert len(turns)==1
    page.evaluate('finish()')
    expect(out).to_have_text('second')
    expect(mic).to_contain_text('正在听')
    assert len(turns)==2 and page.evaluate('opens')==1
    spoken.append('打开标签页再切英文')
    replies.extend([action('navigate_page',page='tags'),action('switch_language',language='en',expectedPage='tags'),dict(content='done')])
    page.evaluate('say()')
    page.wait_for_url(BASE+'/en/tags/')
    expect(out).to_have_text('done')
    assert all(not edit_visible(t) for t in turns[-3:])
    expect(mic).to_contain_text('Listening')
    spoken.append('继续')
    replies.append(dict(content='again'))
    page.evaluate('say()')
    expect(out).to_have_text('again')
    spoken.append('停止监听。')
    page.evaluate('say()')
    expect(toggle).to_have_attribute('aria-expanded','false')
    assert page.evaluate('stops')==1
    toggle.click()
    expect(mic).to_contain_text('Listening')
    page.evaluate('processor && Object.defineProperty(document,"hidden",{value:true,configurable:true});document.dispatchEvent(new Event("visibilitychange"));delete document.hidden')
    expect(mic).to_contain_text('Paused')
    assert page.evaluate('stops')==2
    toggle.click()
    expect(mic).to_contain_text('Listening')
    spoken.append('切中文')
    replies.extend([action('switch_language',language='zh',expectedPage='tags'),dict(content='back')])
    page.evaluate('sessionStorage.block=1;say()')
    page.wait_for_url(BASE+'/tags/')
    expect(mic).to_contain_text('点 Echo 继续')
    assert page.evaluate('opens')==0
    toggle.click()
    expect(mic).to_contain_text('正在听')
    toggle.click()
    assert page.evaluate('stops')==1
    page.reload()
    expect(page.locator('.echo-mode').first).to_contain_text('本地语音')
    assert page.evaluate('opens')==0
    page.goto(BASE+'/harness/agent-runtime/')
    toggle.click()
    expect(mic).to_contain_text('正在听')
    page.evaluate("""() => {
      const first = document.querySelector('article h2 + p');
      first.textContent='term '+ 'x'.repeat(650) + ' ORIGINAL term';
      const next = document.createElement('p');
      next.textContent='NEW term';
      first.after(next);
      window.pick = p => {
        const r=document.createRange();
        r.setStart(p.firstChild,p.textContent.length-4);
        r.setEnd(p.firstChild,p.textContent.length);
        getSelection().removeAllRanges(); getSelection().addRange(r);
        document.dispatchEvent(new Event('selectionchange'));
      };
      window.changeQuote=()=>pick(next);
      pick(first);
    }""")
    spoken.extend(['讲解','再说一下'])
    replies.extend([dict(content='old quote'),dict(content='new quote')])
    page.evaluate('window.releaseVoice=null;holdVoice=true;say()')
    page.wait_for_function('()=>!!window.releaseVoice')
    page.evaluate('changeQuote();releaseVoice()')
    expect(out).to_have_text('old quote')
    page.evaluate('say()')
    expect(out).to_have_text('new quote')
    a,b=[json.loads(turn['messages'][1]['content']) for turn in turns[-2:]]
    assert 'ORIGINAL term' in a['quote']['paragraph'] and b['quote']['paragraph']=='NEW term'
    assert not b['history']
    spoken.extend(['艾可，修改这一段'])
    replies.append(action('edit_view',revision=0,changes=[dict(target='page',style=dict(backgroundColor='#121417'))]))
    page.evaluate('window.releaseVoice=null;holdVoice=true;say()')
    page.wait_for_function('()=>!!window.releaseVoice')
    page.evaluate('getSelection().removeAllRanges();document.dispatchEvent(new Event("selectionchange"));releaseVoice()')
    expect(out).to_contain_text('未应用')
    assert page.evaluate("getComputedStyle(document.body).backgroundColor")!='rgb(18, 20, 23)'
    print('PASS delayed ASR, explicit address, stale edit blocked and selection isolation')
    # A short reply to a clarification retains the preceding question and quote.
    page.evaluate('changeQuote()')
    spoken.extend(['Echo，把这段字的样式调一下','艾可，加粗'])
    replies.append(dict(content='需要怎么调？'))
    page.evaluate('say()')
    expect(out).to_have_text('需要怎么调？')
    initial=json.loads(turns[-1]['messages'][1]['content'])
    assert 'text' not in initial
    request=json.loads(turns[-1]['messages'][2]['content'])
    assert request == {'text':'Echo，把这段字的样式调一下'}
    block=initial['view']['selected']
    replies.extend([action('edit_view',revision=0,changes=[dict(target=block,style=dict(fontWeight='700'))]),
                    dict(content='已加粗')])
    page.evaluate('say()')
    expect(out).to_have_text('已加粗')
    follow=json.loads(turns[-2]['messages'][1]['content'])
    assert follow['history'][-1]==dict(text=request['text'],answer='需要怎么调？')
    assert follow['view']['selected']==block and follow['quote']==initial['quote']
    marked=page.locator('[data-echo-patch] span')
    expect(marked).to_have_text('term')
    expect(marked).to_have_css('font-weight','700')
    assert marked.evaluate("el=>getComputedStyle(el.parentElement).fontWeight!=='700'")
    expect(mic).to_contain_text('正在听')
    print('PASS voice clarification, short reply, same selection and applied style')
    page.locator('.echo-restore button').last.click()
    page.evaluate('changeQuote()')
    def hold_and_release(js):
        spoken.append('Echo，调整选中文字')
        replies.append(action('edit_view',revision=2,changes=[dict(target=block,style=dict(fontStyle='italic'))]))
        page.evaluate('window.releaseVoice=null;holdVoice=true;say()')
        page.wait_for_function('()=>!!window.releaseVoice')
        page.evaluate(js+';releaseVoice()')
    # Selecting a different occurrence, even if collapsed again, cancels the pending edit.
    hold_and_release('pick(document.querySelector("article h2 + p"));getSelection().removeAllRanges();document.dispatchEvent(new Event("selectionchange"))')
    expect(out).to_contain_text('未应用')
    page.wait_for_function('()=>!document.querySelector("[data-echo-patch]")')
    page.evaluate('changeQuote()')
    spoken.append('Echo，调整选中文字')
    replies.extend([action('edit_view',revision=2,changes=[dict(target=block,style=dict(fontStyle='italic'))]),dict(content='斜体生效')])
    page.evaluate('window.releaseVoice=null;holdVoice=true;say()')
    page.wait_for_function('()=>!!window.releaseVoice')
    page.evaluate('getSelection().removeAllRanges();document.dispatchEvent(new Event("selectionchange"));releaseVoice()')
    expect(out).to_have_text('斜体生效')
    expect(marked).to_have_text('term')
    expect(marked).to_have_css('font-style','italic')
    spoken.append('Echo，换成中文')
    replies.extend([action('edit_view',revision=3,changes=[dict(target=block,replace='术语')]),dict(content='词已替换')])
    page.evaluate('say()')
    expect(out).to_have_text('词已替换')
    expect(page.locator('[data-echo-patch]')).to_have_text('NEW 术语')
    final=json.loads(turns[-1]['messages'][-1]['content'])['view']
    updated=next(x for x in final['blocks'] if x['id']==block)
    assert updated['ranges']==[dict(start=4,exact='术语')] and updated['current']=='NEW 术语'
    spoken.extend(['再加粗','Echo，再加粗','Echo，把选区加粗'])
    reminder='请用 Echo 开头重说一次'
    replies.extend([action('get_reading_context',offset=0),dict(content=reminder)])
    page.evaluate('say()')
    expect(out).to_have_text(reminder)
    expect(page.locator('.echo-edit-state')).to_have_attribute('data-state','ordinary')
    assert not any(map(edit_visible,turns[-2:]))
    replies.extend([action('get_reading_context',offset=0),dict(content=reminder),dict(content=reminder)])
    page.evaluate('say()')
    expect(out).to_contain_text('本句已授权')
    assert [t['function']['name'] for t in turns[-1]['tools']]==['edit_view']
    replies.extend([action('get_reading_context',offset=0),dict(content=reminder),
        action('edit_view',revision=4,changes=[dict(target=block,style=dict(fontWeight='700'))]),dict(content='加粗生效')])
    page.evaluate('say()')
    expect(out).to_have_text('加粗生效')
    assert '本句已获' in turns[-4]['messages'][0]['content']
    assert len(turns[-1].get('tools',[]))==0
    expect(marked.last).to_have_text('术语')
    expect(marked.last).to_have_css('font-weight','700')
    assert page.locator('[data-echo-patch]').evaluate("el=>getComputedStyle(el).fontWeight!=='700'")
    print('PASS retained edit after read, no wake-word inheritance, bounded access recheck')
    print('PASS collapsed selection, deliberate reselection, retained range and verified replacement')
    page.locator('.echo-restore button').last.click()
    page.evaluate('changeQuote(); window.liveNode=getSelection().anchorNode.parentElement')
    def rerender(mutation,success):
        spoken.append('Echo，改一下选中的字')
        replies.append(lambda view:action('edit_view',revision=view['revision'],
                                         changes=[dict(target=view['selected'],style=dict(fontWeight='700'))]))
        if success: replies.append(dict(content='换节点后生效'))
        page.evaluate('pick(liveNode);window.finish=null;delay=true;say()')
        page.wait_for_function('()=>!!window.finish')
        page.evaluate("""()=>{const copy=liveNode.cloneNode(true);
            liveNode.replaceWith(copy);window.liveNode=copy;"""+mutation+""";
            getSelection().removeAllRanges();document.dispatchEvent(new Event('selectionchange'));finish()}""")
        if success:
            expect(out).to_have_text('换节点后生效')
            expect(marked).to_have_text('term')
        else:
            expect(out).to_contain_text('未应用')
            assert not page.locator('[data-echo-patch]').count()
    rerender("copy.firstChild.data='OTHER term'",False)
    rerender("copy.after(copy.cloneNode(true))",False)
    page.evaluate('liveNode.nextElementSibling.remove()')
    rerender('',True)
    print('PASS rerender after model request, changed and duplicate targets rejected')
    page.evaluate("""()=>{const el=document.querySelector('article h2 + p');el.textContent='Echo，替换整段';
      const r=document.createRange();r.selectNodeContents(el);getSelection().removeAllRanges();
      getSelection().addRange(r);document.dispatchEvent(new Event('selectionchange'))}""")
    spoken.append('什么意思')
    replies.append(dict(content='reading only'))
    page.evaluate('say()')
    expect(out).to_have_text('reading only')
    user=json.loads(turns[-1]['messages'][1]['content'])
    assert user['selection'].startswith('Echo') and not edit_visible(turns[-1])
    spoken.append('Echo，打开关于页再换背景')
    page.evaluate("sessionStorage.removeItem('block')")
    replies.extend([action('navigate_page',page='about'),dark])
    page.evaluate('say()')
    page.wait_for_url(BASE+'/about/')
    expect(out).to_contain_text('用“Echo”')
    expect(mic).to_contain_text('正在听')
    assert [edit_visible(t) for t in turns[-2:]]==[True,False]
    assert page.evaluate('getComputedStyle(document.body).backgroundColor')==bg
    field=page.locator('#echo-local input')
    new_context=json.loads(turns[-1]['messages'][1]['content'])
    assert not new_context['selection'] and not new_context.get('view') and not new_context.get('quote')
    replies.extend([dark,dict(content='typed edit')])
    field.fill('调暗背景')
    field.press('Enter')
    expect(out).to_have_text('typed edit')
    assert edit_visible(turns[-2]) and page.evaluate('getComputedStyle(document.body).backgroundColor')=='rgb(18, 20, 23)'
    print('PASS E07 quoted wake word, E09 cross-document refusal, E08 typed edit')
    spoken.append('Echo，再改背景')
    replies.append(action('edit_view',revision=1,changes=[dict(target='page',style=dict(backgroundColor='#fafafa'))]))
    page.evaluate('window.finish=null;delay=true;say()')
    page.wait_for_function('()=>!!window.finish')
    toggle.click()
    page.evaluate('finish()')
    expect(toggle).to_have_attribute('aria-expanded','false')
    page.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))')
    assert page.evaluate("getComputedStyle(document.body).backgroundColor")=='rgb(18, 20, 23)'
    print('PASS close before delayed model response prevents edit')
    assert not errors and not replies and not spoken,(errors,replies,spoken)
    print('PASS continuous listening, queued turn, two navigations, follow-up, stop, hidden tab, permission fallback and reload')
    page.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel=os.getenv('BROWSER_CHANNEL') or None)
        try:exercise(browser)
        finally:browser.close()
