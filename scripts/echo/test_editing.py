"""Single-entry Echo edit regression with local fixtures for model and comments."""
import json
import os
from playwright.sync_api import expect, sync_playwright
from test_browser import action, BASE, API, assert_turn, received


def check_text_corrections(page):
    """Exercise the actual retry guard, independently of model phrasing."""
    results = page.evaluate("""async () => {
      const {withinCorrection} = await import('/src/lib/echo/edit-correction.ts')
      const scope = {revision: 2, target: 'b1', field: 'after'}
      const edit = after => ({revision: 2, changes: [{target: 'b1', after}]})
      const original = edit('<strong>Note')
      return Object.fromEntries([
        'Note', '<em>Note</em>', '<em class="x">Note</em>', '<other>Note</other>',
        'Different', ''
      ].map(text => [text, withinCorrection(scope, original, edit(text))]))
    }""")
    assert results == {
        'Note': True, '<em>Note</em>': True, '<em class="x">Note</em>': False,
        '<other>Note</other>': False, 'Different': False, '': False,
    }, results


def check(browser, width, prefix):
    page = browser.new_page(viewport={'width':width,'height':860})
    page.set_default_timeout(9000)
    replies, calls, errors = [], [], []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def route(r):
        req = r.request
        headers = {'Access-Control-Allow-Origin': BASE, 'Access-Control-Allow-Headers':'content-type',
                   'Access-Control-Allow-Methods':'POST'}
        if req.method == 'OPTIONS':
            return r.fulfill(status=204, headers=headers)
        if req.url == API + '/status':
            return r.fulfill(json=dict(model=True,voice=False), headers=headers)
        if req.url != API + '/turn' or not replies:
            errors.append('Unexpected request')
            return r.abort()
        calls.append(received(req.post_data_json))
        r.fulfill(json=replies.pop(0), headers=headers)

    page.route(API+'/**', route)
    # The admin suite can leave approved comments. Wait for a known comment
    # before taking whole-article snapshots, including the non-editable area.
    def comments(route):
        assert route.request.post_data_json['action'] == 'list'
        route.fulfill(json={'items': [{'nick': 'Reader', 'created_at': '2026-01-01',
                                       'content': 'Read-only fixture', 'pinned': False}]})

    page.route(BASE+'/local-comments', comments)
    panel = page.locator('#echo-local')
    output = panel.locator('output')
    undo = panel.locator('.echo-restore button')
    note = page.locator('[data-echo-patch]')
    def visit(path):
        page.goto(BASE+prefix+path)
        if page.locator('article.post').count():
            expect(page.locator('article.post .comments p')).to_have_text('Read-only fixture')
        panel.locator('.echo-toggle').click()
        expect(panel.locator('input')).to_be_visible()
        assert page.locator('#echo-patch').count()==0

    def send(*responses, command='test'):
        assert not replies
        calls.clear()
        replies.extend(responses)
        field=panel.locator('input')
        field.fill(command)
        field.press('Enter')
        page.wait_for_function("""()=>{const t=document.querySelector('#echo-local output').textContent;
            return t && !/^(处理中|Working)/.test(t)}""")
        assert not replies, output.inner_text()

    def edit(rev,changes=None,restore=None,ok=True,change_id=None):
        args = {'revision':rev}
        if restore: args['undo']=restore
        if change_id is not None: args['changeId']=change_id
        if not restore: args['changes']=changes
        tool = action('edit_view',**args)
        if ok:
            send(tool,dict(content='verified'))
            result=json.loads(calls[-1]['messages'][-1]['content'])['result']
            assert not result.get('error') and result['revision']==rev+1,result
        else:
            send(tool)
            assert '未应用' in output.inner_text() or 'not applied' in output.inner_text()

    visit('/')
    check_text_corrections(page)
    color = page.evaluate('getComputedStyle(document.body).backgroundColor')
    state = panel.locator('.echo-edit-state')
    expect(state).to_have_attribute('data-state','ready')
    # Model text alone cannot prove that the browser refused an operation.
    send(dict(content='I do not have write access.'),command='Echo, change the page background to dark gray.')
    assert [t['function']['name'] for t in calls[0]['tools']].count('edit_view') == 1
    assert 'edit_view' in calls[0]['messages'][0]['content']
    assert page.evaluate('getComputedStyle(document.body).backgroundColor') == color
    expect(state).to_have_attribute('data-state','unused')
    dark = dict(target='page',style={'backgroundColor':'#14212a'})
    edit(0,[dark,dict(target='columns',style=dict(gridColumns=2))])
    grid=json.loads(calls[-1]['messages'][-1]['content'])['result']['outcomes'][1]
    assert grid['actual']['gridColumns']==(1 if width<=640 else 2)
    assert grid['status']==('adapted' if width<=640 else 'applied')
    expect(state).to_have_attribute('data-state','applied')
    assert page.evaluate('getComputedStyle(document.body).backgroundColor')=='rgb(20, 33, 42)'
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    undo.last.click()
    expect(state).to_have_attribute('data-state','restored')
    assert page.evaluate('getComputedStyle(document.body).backgroundColor')==color
    edit(2,[dark,dict(target='missing',style=dict(fontSize=20))],ok=False)
    expect(state).to_have_attribute('data-state','rejected')
    assert page.evaluate('getComputedStyle(document.body).backgroundColor')==color
    edit(2,[dict(target='page',style=dict(color='#fafafa',backgroundColor='#ffffff'))],ok=False)
    edit(2,[dict(target='page',style=dict(display='none'))],ok=False)
    edit(2,[dict(target='page',style=dict(position='fixed'))],ok=False)
    edit(2,[dict(target='page',replace='replace app')],ok=False)
    expect(undo.first).to_be_hidden()
    visit('/harness/agent-runtime/?echoLab=patch')
    page.evaluate("""()=>{const a=document.querySelector('article.post');window.before=a.innerHTML;
        window.orig=a.querySelector('template[data-body-start] ~ p');orig.scrollIntoView({block:'center',behavior:'instant'});
        const r=document.createRange();r.selectNodeContents(orig);getSelection().removeAllRanges();getSelection().addRange(r)}""")
    expect(panel.locator('.echo-quote')).to_be_visible()
    send(dict(content='answer only'))
    assert note.count()==0
    req=calls[0]
    tools=[t['function'] for t in req['tools'] if t['function']['name']=='edit_view']
    assert len(tools)==1
    props=tools[0]['parameters']['properties']['changes']['items']['properties']
    assert set(props)=={'target','style','replace','after','ranges'}
    view=json.loads(req['messages'][1]['content'])['view']
    block=view['selected']
    assert block.startswith('b')
    patch=dict(target=block,replace='<ruby>Agent<rt>智能体</rt></ruby>')
    edit(0,[dict(target=block,content='missing operation')],ok=False)
    edit(0,[dict(patch,after='ambiguous')],ok=False)
    malformed=action('edit_view',revision=0,changes=[dict(patch,replace='<b>unfinished')])
    send(malformed,action('edit_view',revision=0,changes=[dict(patch,replace='different text')]))
    expect(state).to_have_attribute('data-state','rejected')
    edit(0,[dict(patch,replace='<b title="x">bad</b>')],ok=False)
    edit(0,[dict(patch,replace='<svg viewBox="0 0 300 120"><rect fill="unsupported"/></svg>')],ok=False)
    assert note.count()==0 and page.evaluate("orig.offsetWidth>0")
    edit(0,[patch])
    expect(note.locator('rt')).to_have_text('智能体')
    assert page.evaluate('orig.isConnected && !orig.offsetWidth')
    edit(0,restore='all',ok=False)
    send(action('get_article_content',version='original'),dict(content='read'))
    text=json.loads(calls[-1]['messages'][-1]['content'])['result']['text']
    assert page.evaluate('orig.textContent') in text and 'Agent智能体' not in text
    edit(1,[dict(target=block,style=dict(fontSize=22))])
    expect(note).to_have_css('font-size','22px')
    edit(2,[dict(target=block,after='<table><tr><td>test</td></tr></table>')])
    assert page.evaluate('!orig.offsetWidth')
    expect(note.locator('rt')).to_have_text('智能体')
    expect(note.locator('td')).to_have_text('test')
    edit(3,restore='last',change_id=3)
    expect(note).to_have_css('font-size','22px')
    undo.first.click()
    expect(note.locator('rt')).to_have_text('智能体')
    undo.last.click()
    assert page.evaluate("orig.isConnected && before===document.querySelector('article.post').innerHTML")
    edit(6,[dict(target=block,after='<svg viewBox="0 0 360 110"><rect x="2" y="2" width="80" height="30" fill="#125520"/><text x="5" y="19">Demo</text></svg>')])
    expect(note.locator('svg rect')).to_be_visible()
    undo.last.click()
    assert page.evaluate("orig.isConnected && before===document.querySelector('article.post').innerHTML")
    # Imperative sentences in the selection are content, not a second task.
    visit('/harness/agent-runtime/')
    page.evaluate("""()=>{const a=document.querySelector('article.post');window.before=a.innerHTML;
        window.orig=a.querySelector('h2 + p');orig.scrollIntoView({block:'center',behavior:'instant'});
        const r=document.createRange();r.selectNodeContents(orig);getSelection().removeAllRanges();getSelection().addRange(r)}""")
    expect(panel.locator('.echo-quote')).to_be_visible()
    send(dict(content='Translation only'),command='请翻译给我看，不要修改网页。')
    expect(state).to_have_attribute('data-state','unused')
    assert note.count()==0 and page.evaluate('orig.offsetWidth>0')
    observed=json.loads(calls[0]['messages'][1]['content'])
    target=observed['view']['selected']
    assert observed['selection']==page.evaluate('orig.textContent')
    translation='创建两篇文章。' if prefix else 'Create two posts.'
    change=action('edit_view',revision=0,changes=[dict(target=target,replace=translation)])
    command='Echo，把这段文字改成中文' if prefix else 'Echo，把这段文字改成英文'
    send(change,dict(content='done'),command=command)
    expect(note).to_have_text(translation)
    assert page.evaluate('!orig.offsetWidth')
    expect(state).to_have_attribute('data-state','applied')
    # Formatting a translation should preserve the actual node, its text and the source.
    note.evaluate('el=>{window.translated=el}')
    def attempt(rev, **fields):
        return action('edit_view',revision=rev,changes=[dict(target=target,**fields)])
    inline=attempt(1,replace=f'<span style="color:red">{translation}</span>')
    color=attempt(1,style=dict(color='#b91c1c'))
    send(inline,attempt(1,style=dict(fontStyle='italic')),command='改成红色')
    expect(state).to_have_attribute('data-state','rejected')
    assert len(calls)==2 and json.loads(calls[1]['messages'][-1]['content'])['result']['correction']['property']=='color'
    send(inline,color,dict(content='done'),command='改成红色')
    context=json.loads(calls[0]['messages'][1]['content'])
    assert context['history'][-1]==dict(text=command,answer='done',outcome='applied')
    assert context['selection']==translation
    assert context['view']['recentEdits'][-1][0]['id']==target
    assert context['view']['lastTarget']==target
    active=next(b for b in context['view']['blocks'] if b['id']==target)
    assert active['current']==translation and active['computed']['backgroundColor']
    assert [t['function']['name'] for t in calls[1]['tools']]==['edit_view']
    prior=json.loads(calls[1]['messages'][-1]['content'])
    assert prior['result']['error']=='Unsupported markup' and prior['view']['revision']==1
    assert not calls[2]['tools']
    expect(note).to_have_css('color','rgb(185, 28, 28)')
    expect(state).to_have_attribute('data-state','applied')
    assert page.evaluate('translated.isConnected && !orig.offsetWidth && !translated.childElementCount')
    # Repair is limited to one attempt on the same target, without editing any text.
    pale=attempt(2,style=dict(color='#eeeeee'))
    for forbidden in (
        dict(content='done'), action('navigate_page',page='about'),
        action('edit_view',revision=2,undo='all'),
        action('edit_view',revision=2,changes=[dark]),
        attempt(2,replace='lost',style=dict(color='#164aa5')),
        attempt(2,style=dict(fontWeight='700')), attempt(3,style=dict(color='#164aa5')), pale
    ):
        send(pale,forbidden,command='换个颜色')
        assert len(calls)==2 and 'agent-runtime' in page.url
        expect(state).to_have_attribute('data-state','rejected')
        expect(note).to_have_css('color','rgb(185, 28, 28)')
        expect(note).to_have_text(translation)
    edit(2,[dict(target=target,replace='<span style="color:blue">different text</span>')],ok=False)
    send(pale,attempt(2,style=dict(color='#164aa5')),dict(content='done'),command='用蓝色')
    expect(note).to_have_css('color','rgb(22, 74, 165)')
    current=json.loads(next(m for m in calls[2]['messages'] if m.get('role')=='tool' and
                            'applied' in json.loads(m['content'])['result'])['content'])['view']
    assert current['revision']==current['undoDepth']==3
    assert next(b for b in current['blocks'] if b['id']==target)['computed']['color']=='rgb(22, 74, 165)'
    undo.first.click()
    expect(note).to_have_css('color','rgb(185, 28, 28)')
    expect(note).to_have_text(translation)
    # The same correction protocol handles unit mistakes, enum values and markup balance.
    send(attempt(4,style=dict(fontSize='21px')),attempt(4,style=dict(fontSize=21)),dict(content='done'))
    expect(note).to_have_css('font-size','21px')
    send(attempt(5,style=dict(fontWeight='bold')),attempt(5,style=dict(fontWeight='700')),dict(content='done'))
    expect(note).to_have_css('font-weight','700')
    send(attempt(6,after='<em>note'),attempt(6,replace='<em>note</em>'))
    expect(state).to_have_attribute('data-state','rejected')
    expect(note).to_have_text(translation)
    send(attempt(6,after='<em>note'),attempt(6,after='<em>note</em>'),dict(content='done'))
    expect(note.locator('em')).to_have_text('note')
    assert page.evaluate('!orig.offsetWidth')
    expect(note.first).to_have_text(translation)
    undo.last.click()
    assert page.evaluate("before===document.querySelector('article.post').innerHTML")
    if width==1440 and prefix:
        # Derive ordinary paragraph properties from the contract, without utterance fixtures.
        page.evaluate("""()=>{orig.scrollIntoView({block:'center',behavior:'instant'});
            const r=document.createRange();r.selectNodeContents(orig);getSelection().removeAllRanges();
            getSelection().addRange(r);document.dispatchEvent(new Event('selectionchange'))}""")
        send(dict(content='observed'))
        view=json.loads(calls[0]['messages'][1]['content'])['view']
        rev=view['revision']
        assert view['selected']==target
        for key,spec in props['style']['properties'].items():
            if key in ('gridColumns','display'):  # Region-only properties
                continue
            value=spec['enum'][0] if 'enum' in spec else '#126060' if 'pattern' in spec else spec['minimum']+1
            send(attempt(rev,style={key:'invalid'}),attempt(rev,style={key:value}),dict(content='done'))
            expect(state).to_have_attribute('data-state','applied')
            undo.first.click()
            assert page.evaluate("before===document.querySelector('article.post').innerHTML"),key
            rev+=2
    visit('/harness/agent-runtime/')
    page.evaluate("""()=>{
      const p=window.source=document.querySelector('article.post h2 + p');
      p.replaceChildren('🌿 名字 alpha beta 中 ',Object.assign(document.createElement('em'),{textContent:'alpha'}),' beta 结束');
      p.scrollIntoView({block:'center',behavior:'instant'});
      window.before=document.querySelector('article.post').innerHTML;
      window.choose=(a,i,b,j)=>{
        const r=document.createRange(); r.setStart(a,i);r.setEnd(b,j);
        getSelection().removeAllRanges(); getSelection().addRange(r);
        document.dispatchEvent(new Event('selectionchange'));
      };
      choose(p.children[0].firstChild,0,p.lastChild,5);
    }""")
    expect(panel.locator('.echo-quote')).to_have_text('alpha beta')
    send(dict(content='observed'))
    initial=json.loads(calls[0]['messages'][1]['content'])['view']
    target=initial['selected']
    start=page.evaluate("source.textContent.lastIndexOf('alpha')")
    active=next(b for b in initial['blocks'] if b['id']==target)
    assert active['ranges']==[dict(start=start,exact='alpha beta')]
    edit(0,[dict(target=target,ranges=[dict(exact='alpha',start=6)],style=dict(fontStyle='italic'))],ok=False)
    edit(0,[dict(target=target,style=dict(textAlign='center'))],ok=False)
    edit(0,[dict(target=target,style=dict(color='#eeeeee',backgroundColor='#ffffff'))],ok=False)
    assert page.evaluate("before===document.querySelector('article.post').innerHTML")
    edit(0,[dict(target=target,style=dict(color='#164aa5'))])
    assert note.locator('span').all_text_contents()==['alpha',' beta']
    assert note.evaluate("el=>getComputedStyle(el).color!=='rgb(22, 74, 165)'")
    expect(note.locator('span').first).to_have_css('color','rgb(22, 74, 165)')
    assert page.evaluate('source.isConnected && !source.offsetWidth')
    edit(1,[dict(target=target,replace='译文')])
    expect(note).to_have_text('🌿 名字 alpha beta 中 译文 结束')
    edit(2,[dict(target=target,style=dict(fontWeight='700'))])
    follow=json.loads(calls[0]['messages'][1]['content'])
    assert next(b for b in follow['view']['blocks'] if b['id']==target)['ranges']==[dict(start=start,exact='译文')]
    if follow['selection']:
        assert follow['selection']=='译文' and '译文' in follow['quote']['paragraph']
    expect(note.get_by_text('译文',exact=True).last).to_have_css('font-weight','700')
    undo.last.click()
    assert page.evaluate("before===document.querySelector('article.post').innerHTML")
    page.evaluate("choose(source,0,source,source.childNodes.length)")
    for ranges in ([dict(exact='beta')],[dict(exact='missing')],[dict(exact='名字'),dict(exact='名字')]):
        edit(4,[dict(target=target,ranges=ranges,style=dict(color='#164aa5'))],ok=False)
    edit(4,[dict(target=target,ranges=[dict(exact='名字'),dict(exact='结束')],style=dict(fontStyle='italic'))])
    assert note.locator('span').all_text_contents()==['名字','结束']
    current=json.loads(calls[-1]['messages'][-1]['content'])['view']
    assert next(b for b in current['blocks'] if b['id']==target)['computed']['fontStyle']=='italic'
    undo.last.click()
    assert page.evaluate("before===document.querySelector('article.post').innerHTML")
    for kind in ('a','code','cross'):
        page.evaluate("""kind=>{
            const el=document.createElement(kind==='cross'?'em':kind);
            el.textContent='protected';
            if(kind==='a') el.href='#test';
            source.replaceChildren('keep ',el);
            if(kind==='cross'){
                const next=document.createElement('p'); next.textContent='another';
                source.after(next);
                choose(source.firstChild,1,next.firstChild,3);
            }else choose(el.firstChild,0,el.firstChild,5);
            window.protectedHTML=source.outerHTML;
        }""",kind)
        expect(panel.locator('.echo-quote')).to_contain_text('prot')
        edit(6,[dict(target=target,replace='wrong')],ok=False)
        assert page.evaluate('source.outerHTML===protectedHTML') and note.count()==0
    print('PASS UTF-16, repeated text, inline emphasis, range bounds, multiple matches and undo')
    def tool_result():
        return json.loads(calls[-1]['messages'][-1]['content'])['result']

    def inspect(**kwargs):
        send(action('get_reading_context', **kwargs),dict(content='observed'))
        return tool_result()

    visit('/harness/agent-runtime/')
    page.evaluate("""()=>{window.orig=document.querySelector('article.post template[data-body-start] ~ p');
        orig.scrollIntoView({block:'center',behavior:'instant'});
        window.before=document.querySelector('article.post').innerHTML}""")
    base=inspect(offset=0)['blocks'][0]
    target=base['id']
    assert base['current']==page.evaluate('orig.textContent')
    assert any(item.get('section') for item in inspect(structure=True)['items'])
    edit(0,[dict(target=target,replace='Simpler words.')])
    edit(1,[dict(target=target,after='<strong>Term</strong> one')])
    first=tool_result()['applied'][0]
    assert first.startswith('n')
    edit(2,[dict(target=target,after='<em>Term</em> two')])
    second=tool_result()['applied'][0]
    assert second!=first and note.all_text_contents()==['Simpler words.','Term one','Term two']
    page.evaluate("()=>{const now=Date.now;Date.now=()=>now()+1801000}")
    observed=inspect(offset=0)['blocks']
    assert not json.loads(calls[0]['messages'][1]['content']).get('history')
    assert observed[1]['inline'][0]['fontWeight']=='700' and observed[2]['inline'][0]['fontStyle']=='italic'
    assert observed[1]['parent']==observed[2]['parent']==target
    send(action('get_article_content'),dict(content='read'))
    assert all(x in tool_result()['text'] for x in ['Simpler words.','Term one','Term two'])
    assert base['current'] not in tool_result()['text']
    send(action('get_article_content',version='original'),dict(content='read'))
    assert 'Simpler words.' not in tool_result()['text'] and base['current'] in tool_result()['text']
    assert inspect(target=target,version='original')['text']==base['current']
    edit(3,[dict(target=first,replace='First changed')])
    edit(4,[dict(target=second,style=dict(fontSize=20))])
    send(action('edit_view',revision=5,undo='last',target=first,changeId=4),dict(content='restored'))
    assert tool_result()['revision']==6 and note.all_text_contents()==['Simpler words.','Term one','Term two']
    expect(note.last).to_have_css('font-size','20px')
    send(action('edit_view',revision=6,undo='last',target=target,changeId=1),dict(content='restored'))
    assert page.evaluate('orig.offsetWidth>0') and note.all_text_contents()==['Term one','Term two']
    send(action('edit_view',revision=7,undo='last',target=first,changeId=2),dict(content='restored'))
    assert note.all_text_contents()==['Term two']
    undo.last.click()
    assert page.evaluate("before===document.querySelector('article.post').innerHTML")
    edit(9,[dict(target=target,after='word '*250+'TAIL!')])
    long_id=tool_result()['applied'][0]
    start=inspect(target=long_id)
    assert start['truncated'] and start['nextOffset']==1200
    rest=inspect(target=long_id,offset=start['nextOffset'])
    assert start['text']+rest['text']=='word '*250+'TAIL!'
    assert inspect(target=long_id,version='original').get('error')
    edit(10,[dict(target=long_id,replace='partial')],ok=False)
    undo.last.click()
    assert page.evaluate("before===document.querySelector('article.post').innerHTML")

    # Preserve earlier turns on failure and support one-click rollback of multiple batches.
    color=page.evaluate('getComputedStyle(document.body).backgroundColor')
    edit(11,[dict(target=target,replace='Keep this')])
    def batch(rev, change):
        return action('edit_view',revision=rev,changes=[change])
    send(batch(12,dark),batch(13,dict(target='article',style=dict(fontSize=23))),
         batch(14,dict(target='missing',style=dict(fontSize=18))))
    expect(state).to_have_attribute('data-state','partial')
    assert page.evaluate("getComputedStyle(document.body).backgroundColor")=='rgb(20, 33, 42)'
    expect(panel.locator('.echo-receipt')).to_contain_text('23px')
    undo.nth(1).click()
    assert page.evaluate('getComputedStyle(document.body).backgroundColor')==color
    expect(note).to_have_text('Keep this')
    send(batch(15,dark),dict(error='Offline'))
    expect(state).to_have_attribute('data-state','applied')
    expect(output).to_contain_text('Reply interrupted' if prefix else '回复中断')
    assert 'Offline' not in output.inner_text()
    undo.last.click()
    assert page.evaluate("before===document.querySelector('article.post').innerHTML")
    send(dict(content='已把正文字号改为24px。'),command='改为24px')
    assert '24px' not in output.inner_text()
    expect(state).to_have_attribute('data-state','unused')
    page.evaluate("""()=>{const f=window.fetch;window.fetch=async(...args)=>{
        const r=await f(...args);
        if(String(args[0]).endsWith('/turn')) window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});
        return r}}""")
    original_html=page.evaluate('orig.outerHTML')
    edit(17,[dict(target=target,style=dict(fontSize=24))],ok=False)
    # Scrolling legitimately updates the series link outside the Markdown body.
    assert page.evaluate('orig.outerHTML')==original_html and not note.count()
    assert 'Reading position changed' in output.inner_text()

    # Forced pressure uses the real context builder and browser; intercept only the model.
    visit('/harness/agent-runtime/')
    start = len(calls)
    replies.extend([action('edit_view',revision=0,changes=[dict(target='b2',replace='temporary text')]),
                    dict(content='done'),dict(content='本页目标为大学英语四级。旧的修改已撤销。'),dict(content='observed')])
    info=page.evaluate("""async()=>{
      const {pageMemory}=await import('/src/lib/echo/context.ts')
      const {agent}=await import('/src/lib/echo/agent.ts')
      const {selectedQuote}=await import('/src/lib/echo/selection.ts')
      const memory=pageMemory({window:12500,reserve:1024,minTail:200,maxTail:600})
      memory.remember('本页解释按大学英语四级难度','好')
      for(let i=0;i<48;i++)memory.remember('复习'+i,'阅读背景'.repeat(80))
      const noop=()=>{}, s=new AbortController().signal;
      const el=document.querySelector('article.post h2+p')
      el.scrollIntoView({block:'center',behavior:'instant'})
      const r=document.createRange();r.selectNodeContents(el);getSelection().removeAllRanges();getSelection().addRange(r)
      const quote=selectedQuote()
      const e=agent(async()=>[],noop,()=>false,noop,noop,()=>quote,()=>quote,noop)
      const normal=pageMemory()
      await e.start('改写',quote.text,normal,s,true,'',quote)
      if(!document.querySelector('[data-echo-patch]'))throw Error('missing edit')
      e.restore(true)
      memory.changeFocus()
      for(let i=0;i<48;i++)memory.remember('复习'+i,'阅读背景'.repeat(80))
      await e.start('解释现在这一段',quote.text,memory,s,false,'',quote)
      return JSON.parse(JSON.stringify(memory.read()))
    }""")
    assert note.count()==0
    assert not replies and '大学英语四级' in info['summary']
    compact,answer=calls[-2:]
    assert len(calls) == start + 4
    assert not compact['tools'] and [m['role'] for m in compact['messages']] == ['system','user']
    assert set(json.loads(compact['messages'][1]['content'])) == {'earlierRequests', 'history'}
    assert answer['messages'][1]['role']=='user' and info['summary'] in answer['messages'][1]['content']
    current = assert_turn(answer, '解释现在这一段', edit=False, summary=True)
    assert current['selection']
    assert not current['view']['recentEdits'],current['view']['recentEdits']
    assert current['history']==info['history'],(len(current['history']),len(info['history']))
    print('PASS compact boundary, fresh selection and read-only tools')

    # Working inside a selection must not shrink the next edit to the last word.
    visit('/harness/agent-runtime/')
    page.evaluate("""()=>{
        const p=document.querySelector('article.post h2+p');
        p.textContent='a fox fox fox end fox';
        p.scrollIntoView({block:'center',behavior:'instant'});
        const r=document.createRange(); r.setStart(p.firstChild,2);r.setEnd(p.firstChild,13);
        getSelection().removeAllRanges();getSelection().addRange(r)
    }""")
    expect(panel.locator('.echo-quote')).to_have_text('fox fox fox')
    send(dict(content='read'))
    item=json.loads(calls[0]['messages'][1]['content'])['view']['selected']
    def word(n):
        return dict(target=item,ranges=[dict(exact='fox',occurrence=n)],replace='wolf')
    edit(0,[word(2)])
    edit(1,[word(2)])
    expect(note.first).to_have_text('a fox wolf wolf end fox')
    edit(2,[word(2)],ok=False)
    edit(2,[dict(target=item,ranges=[dict(exact='fox',occurrence=1,start=2)],replace='unsafe')],ok=False)
    edit(2,[dict(target=item,after='first')])
    a=tool_result()['applied'][0]
    edit(3,[dict(target=item,after='second')])
    edit(4,[dict(target=a,replace='first updated')])
    edit(5,[dict(target=a,ranges=[dict(exact='missing')],replace='bad')],ok=False)
    edit(5,restore='last',ok=False,change_id=5)
    assert page.locator('[data-echo-patch]:visible').all_text_contents()==['a fox wolf wolf end fox','first updated','second']
    undo.first.click()
    assert page.locator('[data-echo-patch]:visible').all_text_contents()==['a fox wolf wolf end fox','first','second']
    undo.last.click()
    print('PASS selection scope, repeated word, sibling notes, failed undo')

    # A real selection survives follow-up actions on its note. Keep the first occurrence intact.
    visit('/harness/agent-runtime/')
    page.evaluate("""()=>{window.orig=document.querySelector('article.post template[data-body-start] ~ p');
        orig.textContent='Two advanced terms. Another advanced term.';
        orig.scrollIntoView({block:'center',behavior:'instant'});
        window.readBody=()=>{
            const r=document.createRange(),a=document.querySelector('article.post');
            r.setStartAfter(a.querySelector('template[data-body-start]'));
            r.setEndBefore(a.querySelector('template[data-body-end]'));
            const box=document.createElement('div');box.append(r.cloneContents());return box.innerHTML
        };
        window.before=readBody();
        const start=orig.textContent.lastIndexOf('advanced'), r=document.createRange();
        r.setStart(orig.firstChild,start);r.setEnd(orig.firstChild,start+8);
        getSelection().removeAllRanges();getSelection().addRange(r)}""")
    expect(panel.locator('.echo-quote')).to_be_visible()
    send(dict(content='meaning'))
    target=json.loads(calls[0]['messages'][1]['content'])['view']['selected']
    page.evaluate("""()=>{const f=window.fetch;window.fetch=async(...args)=>{
        const r=await f(...args);
        if(String(args[0]).endsWith('/turn')){
            window.fetch=f;window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});
            window.scrolledAway=orig.getBoundingClientRect().bottom<0;
        }
        return r}}""")
    edit(0,[dict(target=target,replace='hard')])
    assert page.evaluate('window.scrolledAway')
    note.first.scroll_into_view_if_needed()
    edit(1,[dict(target=target,after='中文术语')])
    note_id=tool_result()['applied'][0]
    send(action('get_article_content'),dict(content='explained'))
    assert 'Two advanced terms. Another hard term.' in tool_result()['text']
    edit(2,[dict(target=note_id,ranges=[dict(exact='术语')],style=dict(fontWeight='700'))])
    expect(note.last.locator('span')).to_have_css('font-weight','700')
    edit(3,[dict(target=note_id,style=dict(fontSize=21))])
    expect(note.last).to_have_css('font-size','21px')
    undo.first.click()
    expect(note.last.locator('span')).to_have_css('font-weight','700')
    undo.first.click()
    assert note.last.inner_text()=='中文术语' and note.first.inner_text().endswith('hard term.')
    page.context.set_offline(True)
    try:
        undo.last.click()
        assert page.evaluate("before===readBody()")
    finally:
        page.context.set_offline(False)
    print(width,prefix,'PASS observation, annotation identity, selective undo, paging, partial failure, interrupted response, stale viewport',flush=True)
    assert not errors, errors
    page.close()
    print(width,prefix,'single Echo, rollback, contrast, content, follow-up, bounded correction, undo, original reading passed',flush=True)


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel=os.getenv('BROWSER_CHANNEL') or None)
        try:
            for width in (1440,390):
                for prefix in ('','/en'):
                    check(browser,width,prefix)
        finally:
            browser.close()
