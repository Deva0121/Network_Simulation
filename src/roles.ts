/** Server types in the Add device list. Each one is a server with the right services switched on. */
export interface Role { id: string; name: string; about: string; prefix: string; services: string[]; vms?: boolean }
export const ROLES: Role[] = [
  { id: 'web', name: 'Web', about: 'HTTP and HTTPS, ports 80 and 443', prefix: 'WEB', services: ['http', 'https', 'ssh'] },
  { id: 'app', name: 'Application', about: 'Port 8080', prefix: 'APP', services: ['app', 'ssh'] },
  { id: 'db', name: 'Database', about: 'MySQL, port 3306', prefix: 'DB', services: ['sql', 'ssh'] },
  { id: 'file', name: 'File sharing', about: 'SMB, port 445', prefix: 'FILE', services: ['smb'] },
  { id: 'dns', name: 'DNS', about: 'Names to addresses, port 53', prefix: 'DNS', services: ['dns'] },
  { id: 'dhcp', name: 'DHCP', about: 'Hands out addresses, port 67', prefix: 'DHCP', services: [] },
  { id: 'mail', name: 'Mail', about: 'SMTP and IMAP, ports 25 and 993', prefix: 'MAIL', services: ['smtp', 'imaps'] },
  { id: 'dir', name: 'Directory', about: 'LDAP, ports 389 and 636', prefix: 'DIR', services: ['ldap', 'ldaps'] },
  { id: 'mon', name: 'Monitoring', about: 'Syslog and time, ports 514 and 123', prefix: 'MON', services: ['syslog', 'ntp', 'https'] },
  { id: 'proxy', name: 'Web proxy', about: 'Port 3128', prefix: 'PROXY', services: ['proxy'] },
  { id: 'backup', name: 'Backup', about: 'Port 10000', prefix: 'BACKUP', services: ['backup', 'ssh'] },
  { id: 'vms', name: 'Camera recorder', about: 'Shows camera pictures in 3D', prefix: 'VMS', services: ['https'], vms: true },
]
export const roleOf = (id: string) => ROLES.find(r => r.id === id)
