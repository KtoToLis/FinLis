// FinLis: Telegram-бот (Supabase Edge Function).
// Команды: /start, /game, /price SBER, /catalog, /find <название>, /index, /usd, /help. Кнопка «Играть» открывает игру внутри Telegram (Mini App).
// Бот НЕ хранит данные игроков и ничего не знает об аккаунтах: он показывает котировки и открывает сайт.
// Статистика: бот считает только числа (id чата, дата, счётчики команд), тексты сообщений не сохраняются. Нужен supabase_patch11.sql.
// Администратор видит сводку командой /stats (его Telegram-ID в секрете TG_ADMIN_IDS; свой ID показывает команда /id).
//
// Секреты функции (Supabase -> Edge Functions -> Secrets или `supabase secrets set`):
//   TG_BOT_TOKEN       - токен от @BotFather
//   TG_WEBHOOK_SECRET  - любая длинная случайная строка (латиница/цифры/_/-), её же передаём в setWebhook
//   TG_ADMIN_IDS       - (необязательно) Telegram-ID администраторов через запятую: им доступна команда /stats
// SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY Supabase подставляет в функцию сам (вручную задавать не нужно).
// После деплоя и заполнения секретов один раз откройте в браузере:
//   https://<проект>.supabase.co/functions/v1/tgbot?setup=<TG_WEBHOOK_SECRET>
// Функция сама поставит вебхук, команды, кнопку «Играть» и описание бота.
// Деплой: supabase functions deploy tgbot --no-verify-jwt

const TOKEN = Deno.env.get("TG_BOT_TOKEN") ?? "";
const SECRET = Deno.env.get("TG_WEBHOOK_SECRET") ?? "";
const SITE = "https://ktotolis.github.io/FinLis/oversize.html";
const FEEDBACK = "https://forms.yandex.ru/u/6b298af46f1ca4d0aa277c2a";   // форма «Задать вопрос»
const TERMS = "https://ktotolis.github.io/FinLis/terms.html", PRIVACY = "https://ktotolis.github.io/FinLis/privacy.html";
const ISS = "https://iss.moex.com/iss/";
const SB_URL = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";   // ключ остаётся только внутри функции
const ADMINS = (Deno.env.get("TG_ADMIN_IDS") ?? "").split(/[\s,;]+/).filter((x: string) => /^\d{1,15}$/.test(x));

// Сертификаты Минцифры (публичные, не секрет): корневой и два промежуточных.
const ROOT_CAS = [
`-----BEGIN CERTIFICATE-----
MIIFwjCCA6qgAwIBAgICEAAwDQYJKoZIhvcNAQELBQAwcDELMAkGA1UEBhMCUlUx
PzA9BgNVBAoMNlRoZSBNaW5pc3RyeSBvZiBEaWdpdGFsIERldmVsb3BtZW50IGFu
ZCBDb21tdW5pY2F0aW9uczEgMB4GA1UEAwwXUnVzc2lhbiBUcnVzdGVkIFJvb3Qg
Q0EwHhcNMjIwMzAxMjEwNDE1WhcNMzIwMjI3MjEwNDE1WjBwMQswCQYDVQQGEwJS
VTE/MD0GA1UECgw2VGhlIE1pbmlzdHJ5IG9mIERpZ2l0YWwgRGV2ZWxvcG1lbnQg
YW5kIENvbW11bmljYXRpb25zMSAwHgYDVQQDDBdSdXNzaWFuIFRydXN0ZWQgUm9v
dCBDQTCCAiIwDQYJKoZIhvcNAQEBBQADggIPADCCAgoCggIBAMfFOZ8pUAL3+r2n
qqE0Zp52selXsKGFYoG0GM5bwz1bSFtCt+AZQMhkWQheI3poZAToYJu69pHLKS6Q
XBiwBC1cvzYmUYKMYZC7jE5YhEU2bSL0mX7NaMxMDmH2/NwuOVRj8OImVa5s1F4U
zn4Kv3PFlDBjjSjXKVY9kmjUBsXQrIHeaqmUIsPIlNWUnimXS0I0abExqkbdrXbX
YwCOXhOO2pDUx3ckmJlCMUGacUTnylyQW2VsJIyIGA8V0xzdaeUXg0VZ6ZmNUr5Y
Ber/EAOLPb8NYpsAhJe2mXjMB/J9HNsoFMBFJ0lLOT/+dQvjbdRZoOT8eqJpWnVD
U+QL/qEZnz57N88OWM3rabJkRNdU/Z7x5SFIM9FrqtN8xewsiBWBI0K6XFuOBOTD
4V08o4TzJ8+Ccq5XlCUW2L48pZNCYuBDfBh7FxkB7qDgGDiaftEkZZfApRg2E+M9
G8wkNKTPLDc4wH0FDTijhgxR3Y4PiS1HL2Zhw7bD3CbslmEGgfnnZojNkJtcLeBH
BLa52/dSwNU4WWLubaYSiAmA9IUMX1/RpfpxOxd4Ykmhz97oFbUaDJFipIggx5sX
ePAlkTdWnv+RWBxlJwMQ25oEHmRguNYf4Zr/Rxr9cS93Y+mdXIZaBEE0KS2iLRqa
OiWBki9IMQU4phqPOBAaG7A+eP8PAgMBAAGjZjBkMB0GA1UdDgQWBBTh0YHlzlpf
BKrS6badZrHF+qwshzAfBgNVHSMEGDAWgBTh0YHlzlpfBKrS6badZrHF+qwshzAS
BgNVHRMBAf8ECDAGAQH/AgEEMA4GA1UdDwEB/wQEAwIBhjANBgkqhkiG9w0BAQsF
AAOCAgEAALIY1wkilt/urfEVM5vKzr6utOeDWCUczmWX/RX4ljpRdgF+5fAIS4vH
tmXkqpSCOVeWUrJV9QvZn6L227ZwuE15cWi8DCDal3Ue90WgAJJZMfTshN4OI8cq
W9E4EG9wglbEtMnObHlms8F3CHmrw3k6KmUkWGoa+/ENmcVl68u/cMRl1JbW2bM+
/3A+SAg2c6iPDlehczKx2oa95QW0SkPPWGuNA/CE8CpyANIhu9XFrj3RQ3EqeRcS
AQQod1RNuHpfETLU/A2gMmvn/w/sx7TB3W5BPs6rprOA37tutPq9u6FTZOcG1Oqj
C/B7yTqgI7rbyvox7DEXoX7rIiEqyNNUguTk/u3SZ4VXE2kmxdmSh3TQvybfbnXV
4JbCZVaqiZraqc7oZMnRoWrXRG3ztbnbes/9qhRGI7PqXqeKJBztxRTEVj8ONs1d
WN5szTwaPIvhkhO3CO5ErU2rVdUr89wKpNXbBODFKRtgxUT70YpmJ46VVaqdAhOZ
D9EUUn4YaeLaS8AjSF/h7UkjOibNc4qVDiPP+rkehFWM66PVnP1Msh93tc+taIfC
EYVMxjh8zNbFuoc7fzvvrFILLe7ifvEIUqSVIC/AzplM/Jxw7buXFeGP1qVCBEHq
391d/9RAfaZ12zkwFsl+IKwE/OZxW8AHa9i1p4GO0YSNuczzEm4=
-----END CERTIFICATE-----`,
`-----BEGIN CERTIFICATE-----
MIIHQjCCBSqgAwIBAgICEAIwDQYJKoZIhvcNAQELBQAwcDELMAkGA1UEBhMCUlUx
PzA9BgNVBAoMNlRoZSBNaW5pc3RyeSBvZiBEaWdpdGFsIERldmVsb3BtZW50IGFu
ZCBDb21tdW5pY2F0aW9uczEgMB4GA1UEAwwXUnVzc2lhbiBUcnVzdGVkIFJvb3Qg
Q0EwHhcNMjIwMzAyMTEyNTE5WhcNMjcwMzA2MTEyNTE5WjBvMQswCQYDVQQGEwJS
VTE/MD0GA1UECgw2VGhlIE1pbmlzdHJ5IG9mIERpZ2l0YWwgRGV2ZWxvcG1lbnQg
YW5kIENvbW11bmljYXRpb25zMR8wHQYDVQQDDBZSdXNzaWFuIFRydXN0ZWQgU3Vi
IENBMIICIjANBgkqhkiG9w0BAQEFAAOCAg8AMIICCgKCAgEA9YPqBKOk19NFymrE
wehzrhBEgT2atLezpduB24mQ7CiOa/HVpFCDRZzdxqlh8drku408/tTmWzlNH/br
HuQhZ/miWKOf35lpKzjyBd6TPM23uAfJvEOQ2/dnKGGJbsUo1/udKSvxQwVHpVv3
S80OlluKfhWPDEXQpgyFqIzPoxIQTLZ0deirZwMVHarZ5u8HqHetRuAtmO2ZDGQn
vVOJYAjls+Hiueq7Lj7Oce7CQsTwVZeP+XQx28PAaEZ3y6sQEt6rL06ddpSdoTMp
BnCqTbxW+eWMyjkIn6t9GBtUV45yB1EkHNnj2Ex4GwCiN9T84QQjKSr+8f0psGrZ
vPbCbQAwNFJjisLixnjlGPLKa5vOmNwIh/LAyUW5DjpkCx004LPDuqPpFsKXNKpa
L2Dm6uc0x4Jo5m+gUTVORB6hOSzWnWDj2GWfomLzzyjG81DRGFBpco/O93zecsIN
3SL2Ysjpq1zdoS01CMYxie//9zWvYwzI25/OZigtnpCIrcd2j1Y6dMUFQAzAtHE+
qsXflSL8HIS+IJEFIQobLlYhHkoE3avgNx5jlu+OLYe0dF0Ykx1PGNjbwqvTX37R
Cn32NMjlotW2QcGEZhDKj+3urZizp5xdTPZitA+aEjZM/Ni71VOdiOP0igbw6asZ
2fxdozZ1TnSSYNYvNATwthNmZysCAwEAAaOCAeUwggHhMBIGA1UdEwEB/wQIMAYB
Af8CAQAwDgYDVR0PAQH/BAQDAgGGMB0GA1UdDgQWBBTR4XENCy2BTm6KSo9MI7NM
XqtpCzAfBgNVHSMEGDAWgBTh0YHlzlpfBKrS6badZrHF+qwshzCBxwYIKwYBBQUH
AQEEgbowgbcwOwYIKwYBBQUHMAKGL2h0dHA6Ly9yb3N0ZWxlY29tLnJ1L2NkcC9y
b290Y2Ffc3NsX3JzYTIwMjIuY3J0MDsGCCsGAQUFBzAChi9odHRwOi8vY29tcGFu
eS5ydC5ydS9jZHAvcm9vdGNhX3NzbF9yc2EyMDIyLmNydDA7BggrBgEFBQcwAoYv
aHR0cDovL3JlZXN0ci1wa2kucnUvY2RwL3Jvb3RjYV9zc2xfcnNhMjAyMi5jcnQw
gbAGA1UdHwSBqDCBpTA1oDOgMYYvaHR0cDovL3Jvc3RlbGVjb20ucnUvY2RwL3Jv
b3RjYV9zc2xfcnNhMjAyMi5jcmwwNaAzoDGGL2h0dHA6Ly9jb21wYW55LnJ0LnJ1
L2NkcC9yb290Y2Ffc3NsX3JzYTIwMjIuY3JsMDWgM6Axhi9odHRwOi8vcmVlc3Ry
LXBraS5ydS9jZHAvcm9vdGNhX3NzbF9yc2EyMDIyLmNybDANBgkqhkiG9w0BAQsF
AAOCAgEARBVzZls79AdiSCpar15dA5Hr/rrT4WbrOfzlpI+xrLeRPrUG6eUWIW4v
Sui1yx3iqGLCjPcKb+HOTwoRMbI6ytP/ndp3TlYua2advYBEhSvjs+4vDZNwXr/D
anbwIWdurZmViQRBDFebpkvnIvru/RpWud/5r624Wp8voZMRtj/cm6aI9LtvBfT9
cfzhOaexI/99c14dyiuk1+6QhdwKaCRTc1mdfNQmnfWNRbfWhWBlK3h4GGE9JK33
Gk8ZS8DMrkdAh0xby4xAQ/mSWAfWrBmfzlOqGyoB1U47WTOeqNbWkkoAP2ys94+s
Jg4NTkiDVtXRF6nr6fYi0bSOvOFg0IQrMXO2Y8gyg9ARdPJwKtvWX8VPADCYMiWH
h4n8bZokIrImVKLDQKHY4jCsND2HHdJfnrdL2YJw1qFskNO4cSNmZydw0Wkgjv9k
F+KxqrDKlB8MZu2Hclph6v/CZ0fQ9YuE8/lsHZ0Qc2HyiSMnvjgK5fDc3TD4fa8F
E8gMNurM+kV8PT8LNIM+4Zs+LKEV8nqRWBaxkIVJGekkVKO8xDBOG/aN62AZKHOe
GcyIdu7yNMMRihGVZCYr8rYiJoKiOzDqOkPkLOPdhtVlgnhowzHDxMHND/E2WA5p
ZHuNM/m0TXt2wTTPL7JH2YC0gPz/BvvSzjksgzU5rLbRyUKQkgU=
-----END CERTIFICATE-----`,
`-----BEGIN CERTIFICATE-----
MIIG6DCCBNCgAwIBAgICEAUwDQYJKoZIhvcNAQELBQAwcDELMAkGA1UEBhMCUlUx
PzA9BgNVBAoMNlRoZSBNaW5pc3RyeSBvZiBEaWdpdGFsIERldmVsb3BtZW50IGFu
ZCBDb21tdW5pY2F0aW9uczEgMB4GA1UEAwwXUnVzc2lhbiBUcnVzdGVkIFJvb3Qg
Q0EwHhcNMjQwNzE1MTI1MDQxWhcNMjkwNzE5MTI1MDQxWjBvMQswCQYDVQQGEwJS
VTE/MD0GA1UECgw2VGhlIE1pbmlzdHJ5IG9mIERpZ2l0YWwgRGV2ZWxvcG1lbnQg
YW5kIENvbW11bmljYXRpb25zMR8wHQYDVQQDDBZSdXNzaWFuIFRydXN0ZWQgU3Vi
IENBMIICIjANBgkqhkiG9w0BAQEFAAOCAg8AMIICCgKCAgEA1j0rkZECOt1S8o7I
JY+4YKAxuEa5xaHKHXT2EpkuC/0krqMOjUy2oPIRNgR5g8X0Jl6jamxeGLc4Q1tf
ju6or9oSRYThIUhRsFDQNBiBBEXoBgWxTfiKB2eyT97+pz5TBtBiRCPaLGRHYLRb
9Jz2HkJlxbtNPjtDrF5DPHym+mZ1M1z3hIQYAqJwLpsEBnsw/VxWMlxqHoeewd0h
uJMd71KQ5vOKlz7KrIZ6EobNNa6wItuvsfj3kYCK7O78uLHGXXFxdr8Hae9lMUmC
8F7AFwa+bO1LRlTlqW7rE3rLf+jj70N01N8T3o22v14YBaFBWQWncAVYD2JuL3tH
252+kdNOERf1fLbLRigJAbd+hOhWYlNf963TFDgnNPliHNIW72SygVBnI2V3JwO1
dp1hVKpK/zt8ziGdHW4gmOLTsH50YKdR4jNqUgQv4wASlKn9OpN6zHYc5G8h86fY
BM+zxE5ikGI+I/vIqBuI0eaDU92AWN/YjFLpu8tMu9kLRSCf1vug6FIfDPWVo7iP
ac/SI2v8jnnpaW7ph/Pz3WkzaG7ZZJsfFs+8dploWc6LOoDtbFBhMdGMxu024msC
0PSjZb5ODXPIaO2NsA7fMiAtZcoK6anTUJh4zOP/stA9qsJGNxdrEmiPXSmBZY/N
Y0wkZgZ6JTDhw7038bPvctkblJkCAwEAAaOCAYswggGHMB0GA1UdDgQWBBR3Pdk5
r0K93FvKduru/c4+YSkwXzAfBgNVHSMEGDAWgBTh0YHlzlpfBKrS6badZrHF+qws
hzAOBgNVHQ8BAf8EBAMCAYYwEgYDVR0TAQH/BAgwBgEB/wIBADCBmAYIKwYBBQUH
AQEEgYswgYgwQAYIKwYBBQUHMAKGNGh0dHA6Ly9udWMtY2RwLnZvc2tob2QucnUv
Y2RwL3Jvb3RjYV9zc2xfcnNhMjAyMi5jcnQwRAYIKwYBBQUHMAKGOGh0dHA6Ly9u
dWMtY2RwLmRpZ2l0YWwuZ292LnJ1L2NkcC9yb290Y2Ffc3NsX3JzYTIwMjIuY3J0
MIGFBgNVHR8EfjB8MDqgOKA2hjRodHRwOi8vbnVjLWNkcC52b3NraG9kLnJ1L2Nk
cC9yb290Y2Ffc3NsX3JzYTIwMjIuY3JsMD6gPKA6hjhodHRwOi8vbnVjLWNkcC5k
aWdpdGFsLmdvdi5ydS9jZHAvcm9vdGNhX3NzbF9yc2EyMDIyLmNybDANBgkqhkiG
9w0BAQsFAAOCAgEAmsINXtQ7wwUWvIeOr80MdJS/5G4xhyZOVEmeUorThquT672y
cCg3XCxc4fwbiZqSSbBqntQ7RtiTAKMYMvBageKoVHbzz+R4jX01tKcTx8cDePrz
dJ73bLNUorE7RU9QsW4KyiUeRmjMDV23AUlEvuQFTwgkHXvbac1BBdPn9CrssQuF
5EGohZKcQPFiAAc4SHbRNhlr7uAwgpc/erzI9EAcvA6BVAXcVKoeGpV01uexUgZ6
St5RP9UmDWNA7T4yVXWJ233N0Q8bl+6AswINQ3PosPu6yQQHQjr65YS06epK+AeI
6j+oGR4xI7EhTQhQvaobnGmX/8QQ7XDRYCP2HXYxiffnn/CfZ/BVyKLYeY1ZipjE
nzqdQIC2+Q3WtY8jsVRQMP38WFRmtsIt5snehnPTs5bKGVIcYzj3o3Ex/K7agEz0
zAJ0JR5ivXZOvNkT0g9x1v+S1IkU3e/nX1a+tpRquMtnHX0L2lXArNHUbaOO9EJt
d57WaIpofV5cVhhwShOgAuBc9UMJF3/n4t4RKiPxtsK8P67gcmphMhslj7AMYrYM
ej2NvQZY4m3ub3CPC/PrTjDONvb+8g5xrKtxBjYqC74HSB4dg9G3WimSDUuP2Su6
G2y2TUeyJuCvCLz289VoO0vg7cNdMobE3KCqAiiNhN2VBFxHAUKmUoRcRdw=
-----END CERTIFICATE-----`,
];

type Cols = { columns: string[]; data: unknown[][] };

export function rowsOf(block: Cols | undefined): Record<string, unknown>[] {
  if (!block || !Array.isArray(block.columns) || !Array.isArray(block.data)) return [];
  return block.data.map((r) => Object.fromEntries(block.columns.map((c, i) => [c, r[i]])));
}

export function num(v: unknown): number | null {
  return typeof v === "number" && isFinite(v) ? v : null;
}

export function fmt(n: number, d = 2): string {
  return n.toLocaleString("ru-RU", { minimumFractionDigits: d, maximumFractionDigits: d });
}

export function arrow(p: number | null): string {
  if (p === null) return "";
  return (p > 0 ? "🟢 +" : p < 0 ? "🔴 " : "⚪ ") + fmt(p) + "%";
}

export function parseCommand(text: string): { cmd: string; arg: string } | null {
  const m = /^\/([a-zA-Z0-9_]{1,48})(?:@[A-Za-z0-9_]{3,64})?(?:\s+(.{0,60}))?$/s.exec(text.trim());
  return m ? { cmd: m[1].toLowerCase(), arg: (m[2] ?? "").trim() } : null;
}

export function cleanTicker(s: string): string | null {
  const t = s.trim().toUpperCase();
  return /^[A-Z0-9]{1,12}$/.test(t) ? t : null;
}

// безопасная строка поиска: буквы, цифры, пробел, точка, дефис
export function cleanQuery(s: string): string | null {
  const t = s.replace(/[^\p{L}\p{N} .\-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 30);
  return t.length >= 2 ? t : null;
}

// Каталог: популярные бумаги Мосбиржи (для знакомства; цену и наличие бумаги бот проверяет на бирже).
export const CATALOG: [string, [string, string][]][] = [
  ["🏦 Банки и финансы", [["SBER", "Сбербанк"], ["VTBR", "ВТБ"], ["T", "Т-Технологии"], ["MOEX", "Московская биржа"], ["CBOM", "МКБ"], ["BSPB", "Банк Санкт-Петербург"]]],
  ["🛢 Нефть и газ", [["LKOH", "Лукойл"], ["ROSN", "Роснефть"], ["GAZP", "Газпром"], ["NVTK", "Новатэк"], ["TATN", "Татнефть"], ["SNGS", "Сургутнефтегаз"]]],
  ["⛏ Металлы и добыча", [["GMKN", "Норникель"], ["PLZL", "Полюс"], ["CHMF", "Северсталь"], ["NLMK", "НЛМК"], ["MAGN", "ММК"], ["ALRS", "Алроса"], ["RUAL", "Русал"]]],
  ["💻 Технологии и интернет", [["YDEX", "Яндекс"], ["OZON", "Ozon"], ["POSI", "Positive Technologies"], ["VKCO", "VK"]]],
  ["🛒 Потребительский сектор", [["MGNT", "Магнит"], ["X5", "X5 Group"]]],
  ["📡 Связь и энергетика", [["MTSS", "МТС"], ["RTKM", "Ростелеком"], ["IRAO", "Интер РАО"], ["HYDR", "РусГидро"]]],
  ["🏗 Недвижимость", [["SMLT", "Самолёт"], ["PIKK", "ПИК"]]],
  ["✈️ Транспорт и удобрения", [["AFLT", "Аэрофлот"], ["FLOT", "Совкомфлот"], ["PHOR", "ФосАгро"]]],
  ["📦 Биржевые фонды", [["LQDT", "ВИМ — Ликвидность (денежный рынок)"], ["TMOS", "Индекс МосБиржи (Т-Капитал)"], ["SBMX", "Индекс МосБиржи (СберАМ)"]]],
];

export function catalogText(): string {
  const body = CATALOG.map(([h, items]) => h + "\n" + items.map(([t, n]) => `• ${n} — /price_${t}`).join("\n")).join("\n\n");
  return "📚 Каталог популярных бумаг\nНажмите на команду, чтобы увидеть цену.\n\n" + body +
    "\n\nНужной бумаги нет? Найдите по названию: /find сбер\n(так же ищутся облигации и фонды)\nЭто список для знакомства, а не рекомендация.";
}

const GROUP_LABEL: Record<string, string> = { stock_shares: "акция", stock_dr: "расписка", stock_etf: "фонд", stock_ppif: "фонд", stock_bonds: "облигация" };

export function findLines(rows: Record<string, unknown>[]): string[] {
  const seen = new Set<string>(), out: string[] = [];
  for (const r of rows) {
    const id = String(r.secid ?? ""), g = String(r.group ?? "");
    if (!id || seen.has(id) || r.is_traded !== 1 || !GROUP_LABEL[g]) continue;
    seen.add(id);
    const priced = g !== "stock_bonds" && /^[A-Za-z0-9]{1,12}$/.test(id);
    out.push(`• ${r.shortname ?? r.name} (${GROUP_LABEL[g]}) — ${priced ? "/price_" + id : id}`);
    if (out.length >= 8) break;
  }
  return out;
}

async function findText(q: string): Promise<string> {
  const j = await iss(`securities.json?q=${encodeURIComponent(q)}&limit=20&iss.meta=off&iss.only=securities&securities.columns=secid,shortname,name,group,is_traded`);
  const lines = findLines(rowsOf(j.securities));
  if (!lines.length) return `По запросу «${q}» ничего не нашёл среди торгуемых бумаг. Попробуйте другое слово или тикер: /find газ`;
  return `🔎 Найдено по запросу «${q}»:\n` + lines.join("\n") + "\n\nНажмите на /price_… — покажу цену.";
}

// ---- статистика (только числа, без текстов сообщений) ----
async function sbRpc(fn: string, args: unknown): Promise<unknown> {
  if (!SB_URL || !SB_KEY) return null;
  try {
    const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, {
      method: "POST", headers: { apikey: SB_KEY, authorization: `Bearer ${SB_KEY}`, "content-type": "application/json" },
      body: JSON.stringify(args), signal: AbortSignal.timeout(4000),
    });
    if (!r.ok) { console.error("rpc", fn, r.status); return null; }
    return await r.json().catch(() => null);
  } catch (e) { console.error("rpc", fn, String(e).slice(0, 80)); return null; }
}

async function sbGet(path: string): Promise<unknown> {
  if (!SB_URL || !SB_KEY) return null;
  try {
    const r = await fetch(`${SB_URL}/rest/v1/${path}`, { headers: { apikey: SB_KEY, authorization: `Bearer ${SB_KEY}` }, signal: AbortSignal.timeout(4000) });
    return r.ok ? await r.json().catch(() => null) : null;
  } catch (_) { return null; }
}

const KNOWN = new Set(["start", "game", "help", "price", "index", "usd", "catalog", "find", "stats", "id", "ask", "terms"]);
export function cmdKey(text: string): string {
  const c = parseCommand(text);
  if (!c) return "other";
  const k = c.cmd.startsWith("price_") ? "price" : c.cmd;
  return KNOWN.has(k) ? k : "other";
}

async function touch(chat: number, text: string, lang: unknown): Promise<void> {
  await sbRpc("bot_touch", { p_chat: chat, p_cmd: cmdKey(text), p_lang: typeof lang === "string" ? lang.slice(0, 8) : null });
}

async function statsText(): Promise<string> {
  const s = await sbRpc("bot_stats", {});
  const r = (Array.isArray(s) ? s[0] : s) as Record<string, unknown> | null;
  if (!r || typeof r !== "object") return "Статистика пока недоступна: выполните supabase_patch11.sql в SQL Editor и проверьте, что функция работает в том же проекте.";
  const since = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  const ev = await sbGet(`bot_events?select=cmd,n&day=gte.${since}`);
  const by: Record<string, number> = {};
  if (Array.isArray(ev)) for (const e of ev) by[String(e.cmd)] = (by[String(e.cmd)] ?? 0) + Number(e.n || 0);
  const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `/${k} ${v}`).join(" · ");
  return `📊 Статистика бота\nВсего пользователей: ${r.total}\nСегодня: ${r.today}\nЗа 7 дней: ${r.d7}\nЗа 30 дней: ${r.d30}\nНовых за 7 дней: ${r.new7}\nСообщений всего: ${r.msgs_total}` + (top ? `\n\nКоманды за 7 дней: ${top}` : "") + "\n\nСчитаются только личные чаты; тексты сообщений бот не сохраняет.";
}


// клиент с сертификатом Минцифры: iss.moex.com подписан их центром сертификации
let caClient: unknown = null;
try {
  // deno-lint-ignore no-explicit-any
  const D = Deno as any;
  if (typeof D.createHttpClient === "function") caClient = D.createHttpClient({ caCerts: ROOT_CAS });
} catch (_) { /* без своего клиента */ }

async function iss(path: string): Promise<Record<string, Cols>> {
  const opt = (c?: unknown) => ({ headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000), ...(c ? { client: c } : {}) });
  let r: Response;
  try { r = await fetch(ISS + path, opt()); }
  catch (e) { if (!caClient) throw e; r = await fetch(ISS + path, opt(caClient)); }
  if (!r.ok) throw new Error("moex " + r.status);
  return await r.json();
}

async function priceText(t: string): Promise<string> {
  let s: Record<string, unknown> | undefined, m: Record<string, unknown> | undefined;
  for (const b of ["TQBR", "TQTF"]) {   // сначала акции, затем биржевые фонды
    const j = await iss(`engines/stock/markets/shares/boards/${b}/securities/${t}.json?iss.meta=off&iss.only=securities,marketdata&securities.columns=SECID,SHORTNAME,LOTSIZE&marketdata.columns=SECID,LAST,LASTTOPREVPRICE,VALTODAY`);
    s = rowsOf(j.securities)[0]; m = rowsOf(j.marketdata)[0];
    if (s) break;
  }
  if (!s) return `Не нашёл бумагу «${t}» на основной площадке Мосбиржи. Пример: /price SBER. Не помните тикер? /find название или /catalog`;
  const last = num(m?.LAST), ch = num(m?.LASTTOPREVPRICE), v = num(m?.VALTODAY);
  if (last === null) return `${s.SHORTNAME} (${t}): сейчас нет сделок (биржа закрыта или торги не начались).`;
  return `📈 ${s.SHORTNAME} (${t})\nЦена: ${fmt(last, last < 10 ? 4 : 2)} ₽ ${arrow(ch)}\nЛот: ${s.LOTSIZE} шт.${v ? `\nОборот за день: ${fmt(v / 1e6, 0)} млн ₽` : ""}\n\nДанные Мосбиржи, возможна задержка. Не инвестиционная рекомендация.`;
}

async function indexText(): Promise<string> {
  const j = await iss("engines/stock/markets/index/boards/SNDX/securities/IMOEX.json?iss.meta=off&iss.only=marketdata&marketdata.columns=SECID,CURRENTVALUE,LASTCHANGEPRC");
  const m = rowsOf(j.marketdata)[0];
  const v = num(m?.CURRENTVALUE);
  if (v === null) return "Индекс Мосбиржи сейчас недоступен.";
  return `📊 Индекс Мосбиржи (IMOEX)\n${fmt(v)} ${arrow(num(m?.LASTCHANGEPRC))}`;
}

async function usdText(): Promise<string> {
  const j = await iss("engines/currency/markets/selt/boards/CETS/securities/USD000UTSTOM.json?iss.meta=off&iss.only=marketdata&marketdata.columns=SECID,LAST,LASTCHANGEPRC");
  const m = rowsOf(j.marketdata)[0];
  const v = num(m?.LAST);
  if (v === null) return "Курс доллара на бирже сейчас недоступен.";
  return `💵 USD/RUB (Мосбиржа, TOM)\n${fmt(v)} ₽ ${arrow(num(m?.LASTCHANGEPRC))}`;
}

const HELP = "Я бот учебного симулятора инвестиций FinLis 🦊\n\n/game — открыть игру\n/price SBER — цена акции или фонда на Мосбирже\n/catalog — каталог популярных бумаг с тикерами\n/find сбер — поиск бумаги по названию или тикеру\n/index — индекс Мосбиржи\n/usd — курс доллара\n/ask — задать вопрос\n/terms — соглашение и политика данных\n\nЭто учебный проект. Не инвестиционная рекомендация.";

const HELP_SHORT = "Привет! Я Финис 🦊, помощник симулятора инвестиций FinLis.\nНажмите «Играть» — игра откроется прямо в Telegram.\n\nЯ бот учебного симулятора инвестиций FinLis 🦊\n\n/game — открыть игру\n/price SBER — цена акции на Мосбирже\n/index — индекс Мосбиржи\n/usd — курс доллара\n\nЭто учебный проект. Не инвестиционная рекомендация.\n\n✉️ Вопрос, идея или нашли ошибку? " + FEEDBACK;

export async function answer(text: string, ctx: { fromId?: number; chatId?: number } = {}): Promise<{ text: string; play?: boolean; ask?: boolean }> {
  const c = parseCommand(text);
  if (!c) return { text: "Напишите /help, чтобы увидеть команды.", play: false };
  try {
    switch (c.cmd) {
      case "start": return { text: "Привет! Я Финис 🦊, помощник симулятора инвестиций FinLis.\nНажмите «Играть» — игра откроется прямо в Telegram.\n\n" + HELP, play: true, ask: true };
      case "game": return { text: "Открываю игру 👇", play: true };
      case "ask": return { text: "Есть вопрос, идея или нашли ошибку? Нажмите кнопку: откроется форма обратной связи.", ask: true };
      case "terms": return { text: `Документы FinLis:\n• Пользовательское соглашение: ${TERMS}\n• Политика обработки данных: ${PRIVACY}\n\nБот хранит только номер чата и счётчики команд, тексты сообщений не сохраняются.` };
      case "help": return { text: HELP_SHORT, play: true, ask: true };
      case "price": {
        const t = cleanTicker(c.arg);
        return { text: t ? await priceText(t) : "Укажите тикер: /price SBER. Не помните — /find название или /catalog" };
      }
      case "catalog": return { text: catalogText() };
      case "find": {
        const q = cleanQuery(c.arg);
        return { text: q ? await findText(q) : "Напишите, что искать, например: /find сбер или /find газ. Весь список популярных бумаг: /catalog" };
      }
      case "id": return { text: ctx.fromId ? `Ваш Telegram-ID: ${ctx.fromId}` : "ID не определён." };
      case "stats":
        if (ctx.fromId && ADMINS.includes(String(ctx.fromId))) return { text: await statsText() };
        return { text: "Не знаю такую команду. /help" };
      case "index": return { text: await indexText() };
      case "usd": return { text: await usdText() };
      default: {
        // /price_SBER: нажимаемая форма команды
        const mm = /^price_([a-z0-9]{1,12})$/.exec(c.cmd);
        if (mm) return { text: await priceText(mm[1].toUpperCase()) };
        return { text: "Не знаю такую команду. /help" };
      }
    }
  } catch (_) {
    return { text: "Биржа сейчас не отвечает, попробуйте через минуту." };
  }
}

async function tg(method: string, body: unknown) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  if (!r.ok) {   // в логах функции видно, почему Telegram отклонил ответ (токен в лог не попадает)
    let d = ""; try { d = (await r.text()).slice(0, 300); } catch (_) { /* пусто */ }
    console.error("telegram", method, r.status, d);
  }
  return r;
}

const JSON_H = { "content-type": "application/json" };

// сравнение строк за постоянное время (чтобы секрет нельзя было подобрать по времени ответа)
function same(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}

// Разовая настройка бота после смены токена/секретов. Токен и секрет в ответ не попадают.
async function setup(reqUrl: string): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  const call = async (m: string, b: unknown) => {
    try { const r = await tg(m, b); const j = await r.json().catch(() => ({})); out[m + (b && (b as any).language_code ? ":" + (b as any).language_code : "")] = j.ok ? "ok" : (j.description ?? "error " + r.status); }
    catch (e) { out[m] = "fail " + String(e).slice(0, 80); }
  };
  const me = await tg("getMe", {}).then((r) => r.json()).catch(() => ({}));
  if (!me.ok) return { ok: false, error: "TG_BOT_TOKEN не подходит: возьмите новый токен в @BotFather (/mybots → API Token) и сохраните его в секретах функции" };
  out.bot = "@" + me.result.username;
  const base = (Deno.env.get("SUPABASE_URL") ?? new URL(reqUrl).origin).replace(/\/$/, "");
  await call("setWebhook", { url: base + "/functions/v1/tgbot", secret_token: SECRET, allowed_updates: ["message"], drop_pending_updates: true });
  const cmdsRu = [
    { command: "start", description: "Начать и открыть игру" }, { command: "game", description: "Открыть игру" },
    { command: "price", description: "Цена акции, например /price SBER" }, { command: "catalog", description: "Каталог популярных бумаг" },
    { command: "find", description: "Найти бумагу по названию" }, { command: "ask", description: "Задать вопрос" }, { command: "index", description: "Индекс Мосбиржи" },
    { command: "usd", description: "Курс доллара" }, { command: "help", description: "Справка" },
  ];
  const cmdsEn = [
    { command: "start", description: "Start and open the game" }, { command: "game", description: "Open the game" },
    { command: "price", description: "Share price, e.g. /price SBER" }, { command: "catalog", description: "Catalog of popular securities" },
    { command: "find", description: "Find a security by name" }, { command: "ask", description: "Ask a question" }, { command: "index", description: "MOEX index" },
    { command: "usd", description: "USD rate" }, { command: "help", description: "Help" },
  ];
  await call("setMyCommands", { commands: cmdsRu });
  await call("setMyCommands", { commands: cmdsEn, language_code: "en" });
  await call("setChatMenuButton", { menu_button: { type: "web_app", text: "🦊 Играть", web_app: { url: SITE } } });
  await call("setMyDescription", { description: "Финис 🦊 — помощник учебного симулятора инвестиций FinLis. Нажмите START, и я пришлю кнопку «Играть»: игра откроется прямо в Telegram." });
  await call("setMyDescription", { description: "Finis 🦊 — helper of the FinLis investing simulator. Press START and I will send a “Play” button: the game opens right inside Telegram.", language_code: "en" });
  await call("setMyShortDescription", { short_description: "Учебный симулятор инвестиций на Мосбирже 🦊" });
  await call("setMyShortDescription", { short_description: "Educational MOEX investing simulator 🦊", language_code: "en" });
  const wi = await tg("getWebhookInfo", {}).then((r) => r.json()).catch(() => ({}));
  out.webhook = wi.ok ? { url: wi.result.url, pending: wi.result.pending_update_count, last_error: wi.result.last_error_message ?? null } : "?";
  out.ok = true;
  return out;
}

// В Supabase Edge Functions import.meta.main может быть false, поэтому сервер запускаем и по наличию SUPABASE_URL.
// Тесты импортируют файл без этой переменной и сервер не поднимают.
if (import.meta.main || Deno.env.get("SUPABASE_URL")) {
  Deno.serve(async (req) => {
    // GET из браузера: проверка, что функция жива и секреты заданы (сами значения не показываем).
    // GET ...?setup=<TG_WEBHOOK_SECRET> один раз настраивает бота: вебхук, команды, кнопку «Играть», описание.
    if (req.method !== "POST") {
      const q = new URL(req.url).searchParams.get("setup");
      if (q !== null) {
        if (!SECRET || !TOKEN || !same(q, SECRET)) return new Response(JSON.stringify({ ok: false, error: "forbidden or secrets not set" }), { status: 403, headers: JSON_H });
        return new Response(JSON.stringify(await setup(req.url), null, 2), { headers: JSON_H });
      }
      return new Response(JSON.stringify({ ok: true, bot: "finlis", token_set: !!TOKEN, secret_set: !!SECRET }), { headers: JSON_H });
    }
    // Telegram присылает наш секрет в заголовке: чужие запросы отбрасываем
    if (!SECRET || req.headers.get("x-telegram-bot-api-secret-token") !== SECRET) {
      console.error("webhook: секрет не совпал или не задан (TG_WEBHOOK_SECRET / secret_token в setWebhook)");
      return new Response("forbidden", { status: 403 });
    }
    let u: any;
    try { u = await req.json(); } catch { return new Response("bad", { status: 400 }); }
    const msg = u?.message;
    if (msg && typeof msg.text === "string" && msg.chat?.id) {
      const a = await answer(msg.text, { fromId: typeof msg.from?.id === "number" ? msg.from.id : undefined, chatId: msg.chat.id });
      const body: Record<string, unknown> = { chat_id: msg.chat.id, text: a.text, disable_web_page_preview: true };
      // Mini App открывается только в личном чате; в группах даём обычную ссылку
      const askRow = [{ text: "✉️ Задать вопрос", url: FEEDBACK }];
      const kb = (webApp: boolean) => {
        const rows: unknown[] = [];
        if (a.play) rows.push([webApp ? { text: "🦊 Играть", web_app: { url: SITE } } : { text: "🦊 Играть", url: SITE }]);
        if (a.ask) rows.push(askRow);
        return rows.length ? { inline_keyboard: rows } : undefined;
      };
      const k0 = kb(msg.chat.type === "private");
      if (k0) body.reply_markup = k0;
      try {
        const r = await tg("sendMessage", body);
        // если Telegram не принял кнопку Mini App, отправляем обычную ссылку-кнопку, чтобы ответ не пропал
        if (!r.ok && a.play) {
          body.reply_markup = kb(false);
          await tg("sendMessage", body);
        }
      } catch (e) { console.error("sendMessage", String(e)); }
      if (msg.chat.type === "private") await touch(msg.chat.id, msg.text, msg.from?.language_code);
    }
    return new Response("ok");
  });
}
