"""Trusted side of a model request.

The browser sends a mode, tool names and conversation records. Instructions and tool definitions are
added here, so a forged request can neither replace them nor obtain a tool its mode does not allow.
Conversation records stay untrusted: a client can still lie about its own page or earlier replies.
"""
import copy
import json
from pathlib import Path

import prompts

TOOLS = {t['function']['name']: t for t in
         json.loads(Path(__file__).with_name('tools.json').read_text(encoding='utf8'))}
MAX_MESSAGES = 200
FLAGS = {'start': {'voice', 'contextual', 'edit', 'recheck'}, 'resume': set(), 'compact': set()}


class PolicyError(ValueError):
    """The request does not follow the protocol. Never include its content in the message."""


def require(ok, reason):
    if not ok:
        raise PolicyError(reason)


def instructions(mode):
    kind = mode['kind']
    if kind == 'compact':
        return prompts.COMPACT
    if kind == 'resume':
        return '\n'.join((prompts.SYSTEM, prompts.RESUME))
    parts = [prompts.SYSTEM, prompts.VOICE if mode['voice'] else prompts.TYPED]
    if mode['contextual']:
        parts.append(prompts.CONTEXT)
    parts.append(prompts.EDIT if mode['edit'] else prompts.READ_ONLY)
    if mode['recheck']:
        parts.append(prompts.RECHECK)
    return '\n'.join(parts)


def check_mode(mode):
    require(isinstance(mode, dict) and isinstance(mode.get('kind'), str) and mode['kind'] in FLAGS, 'mode')
    flags = FLAGS[mode['kind']]
    require(mode.keys() == flags | {'kind'} and all(type(mode[k]) is bool for k in flags), 'mode')
    # Background speech is never authorized to edit. A recheck repeats an authorized edit request.
    require(not (mode.get('voice') and mode.get('edit')), 'mode')
    require(not mode.get('recheck') or mode['edit'], 'mode')


def check_tools(names, mode):
    require(isinstance(names, list) and all(isinstance(n, str) and n in TOOLS for n in names), 'tools')
    require(len(set(names)) == len(names), 'tools')
    require(mode['kind'] != 'compact' or not names, 'tools')
    require(mode.get('edit') or 'edit_view' not in names, 'tools')
    require(not mode.get('recheck') or set(names) <= {'edit_view'}, 'tools')


def check_messages(messages, mode):
    require(isinstance(messages, list) and 0 < len(messages) <= MAX_MESSAGES, 'messages')
    require(mode['kind'] != 'compact' or len(messages) == 1, 'messages')
    waiting = None
    for index, message in enumerate(messages):
        require(isinstance(message, dict), 'messages')
        role, content = message.get('role'), message.get('content')
        require(index or role == 'user', 'messages')
        # Each call is answered by the next record, never by an unrelated or invented one.
        require((role == 'tool') == (waiting is not None), 'messages')
        if role == 'tool':
            require(message.keys() == {'role', 'content', 'tool_call_id'} and isinstance(content, str)
                    and message['tool_call_id'] == waiting, 'messages')
            waiting = None
        elif role == 'assistant' and 'tool_calls' in message:
            require(message.keys() == {'role', 'content', 'tool_calls'}
                    and (content is None or isinstance(content, str)), 'messages')
            waiting = check_call(message['tool_calls'])
        else:
            require(role in ('user', 'assistant') and message.keys() == {'role', 'content'}
                    and isinstance(content, str), 'messages')
    require(waiting is None, 'messages')


def check_call(calls):
    require(isinstance(calls, list) and len(calls) == 1 and isinstance(calls[0], dict), 'messages')
    call = calls[0]
    require(call.keys() == {'id', 'type', 'function'} and call['type'] == 'function'
            and isinstance(call['id'], str) and call['id'], 'messages')
    function = call['function']
    require(isinstance(function, dict) and function.keys() == {'name', 'arguments'}
            and isinstance(function['name'], str) and function['name'] in TOOLS
            and isinstance(function['arguments'], str), 'messages')
    return call['id']


def assemble(body):
    """Return the messages and tools for the model, or raise PolicyError."""
    require(isinstance(body, dict) and body.keys() - {'trace'} == {'mode', 'messages', 'tools'}, 'fields')
    mode, messages, names = body['mode'], body['messages'], body['tools']
    check_mode(mode)
    check_tools(names, mode)
    check_messages(messages, mode)
    system = {'role': 'system', 'content': instructions(mode)}
    return [system, *messages], [copy.deepcopy(tool) for name, tool in TOOLS.items() if name in names]
