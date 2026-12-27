"""One request to an OpenAI-compatible chat model. Provider differences stay in this file."""
import http.client
import json
import re
import sys
from collections import namedtuple
from time import monotonic
from urllib.parse import urlsplit

Config = namedtuple('Config', 'provider base model')
# DeepSeek and OpenAI keep their official address. Only "compatible" accepts another one.
PROVIDERS = {
    'deepseek': ('DeepSeek', 'https://api.deepseek.com'),
    'openai': ('OpenAI', 'https://api.openai.com/v1'),
    'compatible': ('Compatible API', None),
}
DEFAULT = Config('deepseek', PROVIDERS['deepseek'][1], 'deepseek-flash')
LOOPBACK = ('localhost', '127.0.0.1', '::1')
MAX_RESPONSE = 4 * 1024 * 1024


class ConfigError(ValueError):
    """The message names the invalid field, never its value."""


def label(config):
    return PROVIDERS[config.provider][0]


def check_base(base):
    if not isinstance(base, str) or len(base) > 300 or not re.fullmatch(r'https?://[A-Za-z0-9._~:/\[\]-]+', base):
        raise ConfigError('baseUrl')
    try:
        url = urlsplit(base)
        host, port = url.hostname, url.port
    except ValueError:
        raise ConfigError('baseUrl') from None
    # The key and page text travel to this address. Plain HTTP must never leave this computer.
    if not host or port == 0 or '..' in url.path or (url.scheme != 'https' and host not in LOOPBACK):
        raise ConfigError('baseUrl')
    return base.rstrip('/')


def configure(provider, base, model):
    if not isinstance(provider, str) or provider not in PROVIDERS:
        raise ConfigError('provider')
    base = check_base(base)
    official = PROVIDERS[provider][1]
    if official and base != official:
        raise ConfigError('baseUrl')
    if not isinstance(model, str) or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._:/@-]{0,127}', model):
        raise ConfigError('model')
    return Config(provider, base, model)


def valid_key(config, key):
    # A compatible or local service may use any token. It must still be safe in a header.
    pattern = r'[\x21-\x7e]{1,256}' if config.provider == 'compatible' else r'sk-[A-Za-z0-9_.-]{16,253}'
    return isinstance(key, str) and bool(re.fullmatch(pattern, key))


def payload(config, messages, tools):
    request = {'model': config.model}
    # Match the response reserve in context.ts. Tool availability only controls actions.
    if config.provider == 'deepseek':
        request.update(temperature=0, thinking={'type': 'disabled'}, max_tokens=1024)
    elif config.provider == 'openai':
        # This limit also counts hidden reasoning. Reasoning models may refuse a custom temperature.
        request.update(max_completion_tokens=4096)
    else:
        request.update(temperature=0, max_tokens=1024)
    request['messages'] = messages
    if tools:
        request['tools'] = tools
        if config.provider == 'openai':
            request['parallel_tool_calls'] = False
    return json.dumps(request).encode()


def ask(config, key, messages, tools, trace=None):
    data = payload(config, messages, tools)
    stats = {'trace': trace if isinstance(trace, str) and re.fullmatch(
        r'[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/(?:compact|[0-9]{1,6})', trace) else None,
        'bytes': len(data)}
    started = mark = monotonic()
    phase = 'connect'

    def advance(next_phase):
        nonlocal mark, phase
        now = monotonic()
        stats[phase + 'Ms'] = round((now - mark) * 1000)
        mark, phase = now, next_phase

    url = urlsplit(config.base)
    connect = http.client.HTTPSConnection if url.scheme == 'https' else http.client.HTTPConnection
    conn = connect(url.hostname, url.port, timeout=30)
    try:
        conn.connect()
        advance('send')
        # http.client never follows a redirect, so the key only reaches the configured address.
        conn.request('POST', url.path + '/chat/completions', data,
                     {'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'})
        advance('headers')
        response = conn.getresponse()
        stats['status'] = response.status
        if response.status != 200:
            return {'error': label(config) + ' HTTP ' + str(response.status)}
        advance('read')
        raw = response.read(MAX_RESPONSE)
        advance('decode')
        choice = json.loads(raw)['choices'][0]
        if choice.get('finish_reason') == 'length':
            phase = 'truncated'
            return {'error': 'Response truncated'}
        message = choice['message']
        # Some services send null instead of leaving the field out.
        result = {'content': message.get('content'), 'tool_calls': message.get('tool_calls') or []}
        advance('complete')
        return result
    except Exception as exc:
        stats['exception'] = type(exc).__name__
        return {'error': 'Local Echo request failed'}
    finally:
        conn.close()
        stats.update(stage=phase, totalMs=round((monotonic() - started) * 1000))
        # Never include message text, headers, exception details or model arguments.
        try:
            print(json.dumps(stats), file=sys.stderr, flush=True)
        except (OSError, ValueError):
            pass  # A closed diagnostic stream must not change the model result.
