# OptiSuite light kit: USB text interface. One command per line, one JSON line back. Send "help" for the list.
import json, sys, time
import select
from kit import Commands, Kit


def main():
    poll = select.poll()
    poll.register(sys.stdin, select.POLLIN)
    commands, line = None, ""
    while True:
        if commands is None:
            commands = Commands(Kit())
        out = commands.tick()
        if out:
            print(json.dumps(out))
        if not poll.poll(5):
            continue
        try:
            ch = sys.stdin.read(1)
        except UnicodeError:
            continue
        if ch == "":
            return
        if ch in "\r\n":
            out = commands.run(line)
            line = ""
            if out:
                print(json.dumps(out))
        elif len(line) < 200:
            line += ch


if __name__ == "__main__":
    main()
