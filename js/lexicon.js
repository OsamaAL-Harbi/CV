// Reference list of skills and terms for IT support, networking, cloud, security, service management and
// digital transformation roles. Used by the job matcher (js/matcher.js) and the portfolio assistant
// (js/assistant.js) to find skills in free text, in English or Arabic. Each entry: canonical name, group,
// then the spellings it may appear as (matched as whole words; Arabic ones also after ال / و / ب / لل).
// No DOM: also imported by the unit tests under Node.

export const GROUPS = {
    net:  { ar: 'الشبكات',            en: 'Networking' },
    sup:  { ar: 'الدعم الفني',        en: 'IT support' },
    sys:  { ar: 'الأنظمة',            en: 'Systems' },
    cld:  { ar: 'الحوسبة السحابية',   en: 'Cloud' },
    sec:  { ar: 'الأمن السيبراني',    en: 'Security' },
    itsm: { ar: 'إدارة خدمات التقنية', en: 'IT service management' },
    dt:   { ar: 'التحول الرقمي',      en: 'Digital transformation' },
    data: { ar: 'البيانات',           en: 'Data' },
    dev:  { ar: 'البرمجة والويب',     en: 'Programming & web' },
    soft: { ar: 'مهارات شخصية',       en: 'Soft skills' }
};

export const LEXICON = [
    // ── Networking
    ['Networking', 'net', 'networking', 'computer networks', 'network administration', 'network support', 'network engineer', 'شبكات', 'الشبكات', 'شبكات الحاسب', 'إدارة الشبكات'],
    ['TCP/IP', 'net', 'tcp/ip', 'tcp ip', 'tcp', 'ip addressing', 'ipv4', 'بروتوكول tcp/ip'],
    ['IPv6', 'net', 'ipv6'],
    ['Subnetting', 'net', 'subnetting', 'subnet', 'subnets', 'vlsm', 'cidr', 'تقسيم الشبكات'],
    ['OSI model', 'net', 'osi', 'osi model', 'نموذج osi'],
    ['Routing', 'net', 'routing', 'routers', 'router', 'static routing', 'static routes', 'بروتوكولات التوجيه', 'توجيه الشبكات', 'راوتر'],
    ['OSPF', 'net', 'ospf'],
    ['BGP', 'net', 'bgp'],
    ['EIGRP', 'net', 'eigrp'],
    ['Switching', 'net', 'switching', 'switches', 'switch', 'layer 2', 'layer 3', 'l2', 'l3', 'سويتشات', 'المبدلات', 'مبدل'],
    ['VLAN', 'net', 'vlan', 'vlans', 'inter-vlan', 'inter vlan', 'router-on-a-stick', '802.1q', 'trunking', 'trunk'],
    ['STP', 'net', 'stp', 'spanning tree', 'spanning-tree', 'rstp'],
    ['EtherChannel', 'net', 'etherchannel', 'lacp', 'link aggregation', 'port channel'],
    ['Cisco', 'net', 'cisco', 'cisco ios', 'ios cli', 'packet tracer', 'سيسكو'],
    ['CCNA', 'net', 'ccna'],
    ['CCNP', 'net', 'ccnp'],
    ['Juniper', 'net', 'juniper', 'junos'],
    ['Wireless / Wi-Fi', 'net', 'wireless', 'wi-fi', 'wifi', 'wlan', 'access point', 'access points', 'شبكات لاسلكية', 'نقاط الوصول', 'واي فاي'],
    ['DNS', 'net', 'dns'],
    ['DHCP', 'net', 'dhcp'],
    ['IPAM / DDI', 'net', 'ipam', 'ddi', 'infoblox'],
    ['NAT', 'net', 'nat'],
    ['VPN', 'net', 'vpn', 'ipsec', 'site-to-site'],
    ['LAN / WAN', 'net', 'lan', 'wan', 'sd-wan'],
    ['Structured cabling', 'net', 'cabling', 'structured cabling', 'rj-45', 'rj45', 'fiber', 'fibre', 'sfp', 'تمديد الكابلات', 'الكابلات', 'الألياف'],
    ['Network monitoring', 'net', 'network monitoring', 'monitoring', 'noc', 'network operations center', 'network operations', 'مراقبة الشبكات', 'مراقبة الشبكة', 'مركز عمليات الشبكة', 'مركز عمليات الشبكات'],
    ['PRTG', 'net', 'prtg'],
    ['SolarWinds', 'net', 'solarwinds'],
    ['Zabbix / Nagios', 'net', 'zabbix', 'nagios'],
    ['SNMP', 'net', 'snmp'],
    ['WMI', 'net', 'wmi'],
    ['Wireshark', 'net', 'wireshark', 'packet capture', 'packet analysis'],
    ['QoS', 'net', 'qos', 'quality of service'],
    ['Troubleshooting', 'sup', 'troubleshooting', 'troubleshoot', 'diagnose', 'diagnosing', 'root cause', 'استكشاف الأعطال', 'حل المشكلات التقنية', 'تشخيص الأعطال', 'إصلاح الأعطال'],

    // ── IT support and systems
    ['Technical support', 'sup', 'technical support', 'it support', 'desktop support', 'end-user support', 'end user support', 'user support', 'الدعم الفني', 'دعم فني', 'الدعم التقني', 'دعم المستخدمين'],
    ['Help desk', 'sup', 'help desk', 'helpdesk', 'service desk', 'servicedesk', 'مكتب المساعدة', 'مكتب الخدمة'],
    ['Hardware', 'sup', 'hardware', 'pc hardware', 'printers', 'peripherals', 'العتاد', 'الطابعات'],
    ['Remote support', 'sup', 'remote support', 'remote desktop', 'rdp', 'anydesk', 'teamviewer', 'الدعم عن بعد'],
    ['Windows', 'sys', 'windows', 'windows 10', 'windows 11', 'ويندوز'],
    ['Windows Server', 'sys', 'windows server'],
    ['Linux', 'sys', 'linux', 'ubuntu', 'red hat', 'rhel', 'centos', 'bash', 'لينكس'],
    ['macOS', 'sys', 'macos', 'mac os'],
    ['Active Directory', 'sys', 'active directory', 'ad ds', 'group policy', 'gpo', 'الدليل النشط'],
    ['Microsoft 365', 'sys', 'microsoft 365', 'office 365', 'm365', 'o365', 'exchange online', 'microsoft office', 'ms office', 'microsoft excel', 'ms excel', 'microsoft teams', 'microsoft outlook'],
    ['Virtualization', 'sys', 'virtualization', 'vmware', 'hyper-v', 'virtualbox', 'esxi', 'virtual machines', 'المحاكاة الافتراضية', 'الأجهزة الافتراضية'],
    ['Backup & recovery', 'sys', 'backup', 'backups', 'disaster recovery', 'النسخ الاحتياطي'],
    ['PowerShell', 'sys', 'powershell'],
    ['Scripting', 'dev', 'scripting', 'automation scripts', 'python', 'بايثون'],

    // ── Cloud
    ['Cloud computing', 'cld', 'cloud', 'cloud computing', 'الحوسبة السحابية', 'السحابة'],
    ['AWS', 'cld', 'aws', 'amazon web services', 'ec2', 's3', 'cloud practitioner'],
    ['Azure', 'cld', 'azure', 'microsoft azure', 'az-900', 'entra id', 'azure ad'],
    ['Google Cloud', 'cld', 'google cloud', 'gcp'],
    ['Docker / containers', 'cld', 'docker', 'containers', 'kubernetes', 'k8s'],

    // ── Security
    ['Cybersecurity', 'sec', 'cybersecurity', 'cyber security', 'information security', 'it security', 'الأمن السيبراني', 'أمن المعلومات'],
    ['Network security', 'sec', 'network security', 'أمن الشبكات'],
    ['Firewalls', 'sec', 'firewall', 'firewalls', 'fortinet', 'fortigate', 'palo alto', 'asa', 'جدار الحماية', 'الجدار الناري'],
    ['NAC / 802.1X', 'sec', 'nac', 'network access control', '802.1x', 'clearpass', 'mab', 'radius', 'ise'],
    ['Endpoint security', 'sec', 'antivirus', 'endpoint security', 'edr', 'مكافحة الفيروسات'],
    ['SIEM / SOC', 'sec', 'siem', 'soc', 'splunk', 'qradar', 'security operations'],
    ['ISC2 / Security+', 'sec', 'isc2', 'cc certification', 'security+', 'comptia security+'],
    ['IAM', 'sec', 'iam', 'identity and access', 'access management', 'mfa', 'إدارة الهوية', 'الهوية الرقمية'],
    ['NCA ECC', 'sec', 'nca', 'ecc', 'essential cybersecurity controls', 'الضوابط الأساسية للأمن السيبراني', 'الهيئة الوطنية للأمن السيبراني'],

    // ── IT service management
    ['ITIL', 'itsm', 'itil', 'itil 4', 'itil v4'],
    ['ITSM', 'itsm', 'itsm', 'it service management', 'إدارة خدمات تقنية المعلومات', 'إدارة خدمات التقنية'],
    ['Incident management', 'itsm', 'incident management', 'incidents', 'incident', 'إدارة الحوادث', 'البلاغات', 'إدارة البلاغات'],
    ['Ticketing systems', 'itsm', 'ticketing', 'tickets', 'ticket', 'servicenow', 'service now', 'jira service', 'servicedesk plus', 'manageengine', 'glpi', 'التذاكر', 'نظام التذاكر', 'تذاكر الدعم'],
    ['Problem & change management', 'itsm', 'problem management', 'change management', 'إدارة التغيير', 'إدارة المشكلات'],
    ['SLA', 'itsm', 'sla', 'slas', 'service level', 'اتفاقية مستوى الخدمة', 'مستوى الخدمة'],
    ['Asset management', 'itsm', 'asset management', 'it assets', 'inventory', 'cmdb', 'إدارة الأصول', 'الأصول التقنية'],
    ['Knowledge base', 'itsm', 'knowledge base', 'kb articles', 'قاعدة المعرفة'],

    // ── Digital transformation, process and data
    ['Digital transformation', 'dt', 'digital transformation', 'التحول الرقمي'],
    ['Business process analysis', 'dt', 'business process', 'process analysis', 'process improvement', 'process mapping', 'workflow', 'workflows', 'تحليل العمليات', 'تحسين الإجراءات', 'سير العمل', 'أتمتة الإجراءات'],
    ['BPMN', 'dt', 'bpmn', 'process modeling', 'process modelling', 'نمذجة العمليات'],
    ['Requirements gathering', 'dt', 'requirements gathering', 'requirements analysis', 'business analysis', 'business analyst', 'جمع المتطلبات', 'تحليل المتطلبات', 'تحليل الأعمال'],
    ['Project management', 'dt', 'project management', 'pmp', 'agile', 'scrum', 'إدارة المشاريع'],
    ['KPIs', 'dt', 'kpi', 'kpis', 'key performance indicators', 'performance indicators', 'مؤشرات الأداء'],
    ['Data governance', 'data', 'data governance', 'data management', 'حوكمة البيانات', 'إدارة البيانات'],
    ['Reporting & dashboards', 'data', 'dashboards', 'dashboard', 'power bi', 'tableau', 'التقارير', 'لوحات المعلومات'],
    ['Data analysis', 'data', 'data analysis', 'data analytics', 'analytics', 'تحليل البيانات'],
    ['SQL', 'data', 'sql', 'mysql', 'sql server', 'postgresql', 'database', 'databases', 'قواعد البيانات'],
    ['Documentation', 'dt', 'documentation', 'technical documentation', 'technical writing', 'التوثيق', 'التوثيق الفني', 'كتابة التقارير'],
    ['ISO standards', 'dt', 'iso 27001', 'iso 20000', 'iso 9001', 'iso'],

    // ── Programming and web
    ['HTML & CSS', 'dev', 'html', 'html5', 'css', 'css3'],
    ['JavaScript', 'dev', 'javascript', 'js', 'typescript'],
    ['PHP', 'dev', 'php', 'laravel'],
    ['Git', 'dev', 'git', 'github', 'gitlab', 'version control'],

    // ── Soft skills
    ['Communication', 'soft', 'communication', 'communication skills', 'stakeholder', 'stakeholders', 'customer service', 'التواصل', 'مهارات التواصل', 'خدمة العملاء'],
    ['Teamwork', 'soft', 'teamwork', 'team player', 'collaboration', 'العمل الجماعي', 'العمل ضمن فريق', 'روح الفريق'],
    ['Problem solving', 'soft', 'problem solving', 'problem-solving', 'analytical', 'analytical thinking', 'حل المشكلات', 'التفكير التحليلي'],
    ['Time management', 'soft', 'time management', 'prioritization', 'إدارة الوقت'],
    ['Attention to detail', 'soft', 'attention to detail', 'detail-oriented', 'detail oriented', 'الدقة', 'الاهتمام بالتفاصيل'],
    ['Shift work', 'soft', 'shifts', 'shift work', '24/7', 'on-call', 'on call', 'نظام الورديات', 'ورديات', 'المناوبات'],
    ['Arabic & English', 'soft', 'bilingual', 'english', 'arabic', 'الإنجليزية', 'اللغة الإنجليزية', 'العربية']
];

// Lowercase, no Arabic diacritics or tatweel, one form of alef / yaa / taa marbuta, single spaces
export function normalize(text) {
    return String(text ?? '').toLowerCase().normalize('NFKC')
        .replace(/[ً-ٰٟـ]/g, '')
        .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
        .replace(/[‌-‏‪-‮]/g, '')
        .replace(/\s+/g, ' ');
}

const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ARABIC = /[؀-ۿ]/;
// Letters and digits only: Arabic punctuation (، ؛ ؟) sits in the same Unicode block and must still split words
const WORD = 'a-z0-9\\u0621-\\u064A\\u0660-\\u0669\\u066E-\\u06D3';

// One regular expression per entry, built once
let compiled = null;
function entries() {
    if (!compiled) {
        compiled = LEXICON.map(([name, group, ...aliases]) => {
            const parts = [...new Set(aliases.map(normalize))].sort((a, b) => b.length - a.length).map(a => {
                const body = escapeRe(a).replace(/ /g, '[\\s\\-]?');
                // Arabic words take prefixes: الشبكات، وشبكات، بالشبكات، للشبكات. English terms in Arabic text take
                // them too, written joined: «وVLAN»، «بـITIL» (the tatweel is already removed), «والـBGP»
                return ARABIC.test(a) ? `(?:ال|وال|بال|لل|و|ب|ل)?${body.replace(/^ال/, '')}` : `(?:وال|بال|لل|ال|و|ب|ل)?${body}`;
            });
            return { name, group, re: new RegExp(`(?:^|[^${WORD}])(?:${parts.join('|')})(?=$|[^${WORD}])`) };
        });
    }
    return compiled;
}

// The canonical names of the lexicon entries found in a text, in lexicon order
export function findTerms(text) {
    const n = ` ${normalize(text)} `;
    return entries().filter(e => e.re.test(n)).map(e => e.name);
}

// Credentials, not skills: a CV only "has" them when an earned certificate names them
export const CREDENTIALS = new Set(['CCNA', 'CCNP', 'ISC2 / Security+']);

export const groupOf = name => LEXICON.find(e => e[0] === name)?.[1] || 'soft';
