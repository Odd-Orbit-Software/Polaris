# Passive DNS query logger for webOS (Python 2.7). Read-only: sniffs packets,
# changes no network config. Logs to a TSV in tmpfs and exits after a timeout.
# Usage: python dnslog.py <outfile> [seconds]
import os, socket, struct, sys, time

OUT = sys.argv[1]
END = time.time() + (int(sys.argv[2]) if len(sys.argv) > 2 else 4 * 3600)
QT = {1: 'A', 28: 'AAAA', 5: 'CNAME', 12: 'PTR', 16: 'TXT', 33: 'SRV', 65: 'HTTPS'}

def qname(d, o):
    labels = []
    while o < len(d):
        n = ord(d[o])
        if n == 0:
            return '.'.join(labels).lower(), o + 1
        if n & 0xC0:
            return None, o
        labels.append(d[o + 1:o + 1 + n])
        o += 1 + n
    return None, o

_inode_pid = {}
def proc_for_port(port):
    inode = None
    for f in ('/proc/net/udp', '/proc/net/udp6'):
        try:
            for line in open(f).readlines()[1:]:
                p = line.split()
                if int(p[1].split(':')[1], 16) == port:
                    inode = p[9]; break
        except IOError:
            pass
        if inode:
            break
    if not inode:
        return '?'
    if inode in _inode_pid:
        return _inode_pid[inode]
    target = 'socket:[%s]' % inode
    for pid in os.listdir('/proc'):
        if not pid.isdigit():
            continue
        try:
            fds = os.listdir('/proc/%s/fd' % pid)
        except OSError:
            continue
        for fd in fds:
            try:
                if os.readlink('/proc/%s/fd/%s' % (pid, fd)) == target:
                    try:
                        cmd = open('/proc/%s/cmdline' % pid).read().split('\0')[0]
                    except IOError:
                        cmd = '?'
                    name = os.path.basename(cmd) or '?'
                    # Name apps by their install dir (e.g. youtube.leanback.v4)
                    if '/applications/' in cmd:
                        name = cmd.split('/applications/')[1].split('/')[0]
                    _inode_pid[inode] = name
                    return name
            except OSError:
                pass
    return '?'

s = socket.socket(socket.AF_PACKET, socket.SOCK_RAW, socket.htons(3))
s.settimeout(5)
out = open(OUT, 'a', 0)
while time.time() < END:
    try:
        pkt, addr = s.recvfrom(65535)
    except socket.timeout:
        continue
    ifname, pkttype = addr[0], addr[2]
    if ifname == 'lo' and pkttype == 4:   # loopback packets seen twice; keep one
        continue
    et = struct.unpack('!H', pkt[12:14])[0]
    if et == 0x0800:
        ihl = (ord(pkt[14]) & 0x0F) * 4
        if ord(pkt[23]) != 17:
            continue
        u = 14 + ihl
    elif et == 0x86DD:
        if ord(pkt[20]) != 17:
            continue
        u = 54
    else:
        continue
    sport, dport = struct.unpack('!HH', pkt[u:u + 4])
    if dport != 53:
        continue
    d = pkt[u + 8:]
    if len(d) < 12 or (ord(d[2]) & 0x80):  # skip responses
        continue
    name, o = qname(d, 12)
    if not name:
        continue
    qt = struct.unpack('!H', d[o:o + 2])[0] if o + 2 <= len(d) else 0
    who = proc_for_port(sport) if ifname == 'lo' else 'upstream'
    out.write('%s\t%s\t%s\t%s\t%s\n' % (time.strftime('%H:%M:%S'), ifname, who, QT.get(qt, qt), name))
