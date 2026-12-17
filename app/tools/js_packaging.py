"""Compact indentation in explicitly identified translation dictionaries.

The source stays readable. Only dictionary blocks in modes.js are touched; the
rest of the script, including comments and notices, is copied byte for byte.
Fail closed if a block stops being a simple, single-line string dictionary.
"""

import re

BLOCKS = (
    'TMODE_FULL', 'TPLAN', 'TPLAN2', 'TV41', 'TV42', 'TV43',
    'WORKOUT_SAFETY', 'EXERCISE_SAFETY', 'INFORMATION_USE',
)
LINE = re.compile(r'''^\s*(?:(?:[a-z]{2}|"[a-z]{2}")\s*:\s*\{|\},?|(?:"[^"\\]+"|'[^'\\]+')\s*:.*)$''')


def compact_dictionaries(source: str) -> str:
    for name in BLOCKS:
        pattern = re.compile(r'(?ms)^(const ' + name + r' = \{\n)(.*?)(^\};)')
        matches = list(pattern.finditer(source))
        if len(matches) != 1:
            raise ValueError('expected one simple dictionary: ' + name)
        match = matches[0]
        body = match.group(2)
        if any(token in body for token in ('`', '\\\n', '\\\r', '/*', '*/', '//', '\u2028', '\u2029')):
            raise ValueError('unsupported syntax in dictionary: ' + name)
        if any(line.strip() and not LINE.fullmatch(line) for line in body.splitlines()):
            raise ValueError('unexpected dictionary line: ' + name)
        packed = re.sub(r'(?m)^[ \t]+', '', body)
        source = source[:match.start(2)] + packed + source[match.end(2):]
    return source


# The selected sources use these regular expressions. Reject other ambiguous
# slash forms rather than guessing whether they are a division or a regex.
CODE_REGEXES = (
    '/&/g', '/</g', '/>/g', '/"/g', '/ /g', '/jsdom/i',
    r'/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/',
    r'/^(\d{2}):(\d{2})$/', r'/^-?\d+(\.\d+)?$/', '/webgl|runtime/i',
)


def compact_code_indentation(source: str) -> str:
    """Remove code indentation and safe horizontal spacing, never newlines.

    Copy every comment and string. Keep whitespace between operators to avoid
    changing e.g. `a + +b` into `a++b`. The source-specific scanner fails
    closed on templates, multiline strings, ambiguous regexes and comment
    delimiters hidden inside literals. Expand tests before supporting new syntax.
    """
    if '\u2028' in source or '\u2029' in source:
        raise ValueError('unsupported JavaScript line separator')
    out = []
    i, state, line_start, previous = 0, 'code', True, ''
    block_open = block_close = line_comments = 0
    while i < len(source):
        if line_start and state == 'code':
            j = i
            while j < len(source) and source[j] in ' \t':
                j += 1
            # Preserve indentation on comment and blank lines too.
            if j < len(source) and source[j] not in '\r\n' and not source.startswith(('/*', '//'), j):
                i = j
            line_start = False
        c = source[i]
        pair = source[i:i+2]
        if state == 'line':
            out.append(c)
            if c == '\n':
                state, line_start = 'code', True
        elif state == 'block':
            if pair == '*/':
                out.append(pair); i += 1; state = 'code'; block_close += 1
            else:
                out.append(c)
                if c == '\n': line_start = True
        elif state in ("'", '"'):
            if c in '\r\n`':
                raise ValueError('unsupported JavaScript string')
            if c == '\\':
                if i+1 >= len(source) or source[i+1] in '\r\n':
                    raise ValueError('unsupported JavaScript string continuation')
                out.append(source[i:i+2]); i += 1
            else:
                out.append(c)
                if c == state: state, previous = 'code', 'v'
        elif pair == '//':
            out.append(pair); i += 1; state = 'line'; line_comments += 1
        elif pair == '/*':
            out.append(pair); i += 1; state = 'block'; block_open += 1
        elif c in ("'", '"'):
            out.append(c); state = c
        elif c in ' \t':
            j = i
            while j < len(source) and source[j] in ' \t':
                j += 1
            before = source[i-1] if i else ''
            after = source[j] if j < len(source) else ''
            operators = '=<>*/%&|!?+-'
            join_operator = bool(before and after and before in operators and after in operators)
            if not join_operator and ((before and before in '([{,:;' + operators) or
                                      (after and after in ')]},:;' + operators)):
                i = j-1
            else:
                out.append(source[i:j]); i = j-1
        elif c in '`\\':
            raise ValueError('unsupported JavaScript syntax')
        elif c == '/':
            regex = next((r for r in CODE_REGEXES if source.startswith(r, i)), None)
            if regex:
                out.append(regex); i += len(regex)-1; previous = 'v'
            else:
                tail = source[i+1:].lstrip(' \t')
                if not previous or not (previous.isalnum() or previous in ')]') or not tail or not (tail[0].isalnum() or tail[0] in '(+-'):
                    raise ValueError('ambiguous JavaScript slash')
                out.append(c); previous = c
        else:
            out.append(c)
            if c == '\n': line_start = True
            elif not c.isspace(): previous = c
        i += 1
    if state not in ('code', 'line'):
        raise ValueError('unfinished JavaScript string or comment')
    if (block_open != source.count('/*') or block_close != source.count('*/') or
            line_comments != source.count('//')):
        raise ValueError('ambiguous JavaScript comment delimiter')
    return ''.join(out)
