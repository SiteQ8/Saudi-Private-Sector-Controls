# <img src="docs/mark.svg" width="36" height="36" alt="" align="center"> Saudi cybersecurity controls for the private sector

![Ten seconds of the tool: an invented company enters its staff count and assesses its backup controls](docs/about/flow-en.gif)

Find out which NCNICC-1:2025 controls bind your company, assess them and prepare the documents.

**[Open it](https://siteq8.github.io/Saudi-Private-Sector-Controls/)** | [How it works](https://siteq8.github.io/Saudi-Private-Sector-Controls/about/en/) | [بالعربية](#بالعربية)

The controls come from the National Cybersecurity Authority (NCA) and cover private companies in Saudi Arabia that run no critical national infrastructure. The NCA published them in Arabic only. This toolkit has them in Arabic and English.

## Which controls bind you

Meeting either condition is enough.

| | Category A, large | Category B, small or medium |
| --- | --- | --- |
| Full-time employees | More than 250 | 6 to 249 |
| Or yearly revenue | More than SAR 200 million | SAR 3 to 200 million |
| Mandatory controls | 65 | 26 |
| Topics with a mandatory control | 22 | 13 |

The controls bind the companies the NCA circulates them to. The document gives no category for exactly 250 employees, so the tool applies the stricter one and says so.

## What it does

1. **Shows your controls.** Each has its page in the NCA document, the stated minimum where there is one, first steps and evidence.
2. **Assesses them.** Mark each as met, partly met, not met or not applicable, with an owner and where the evidence is. It warns you when a control is marked as met while part of its minimum is still open.
3. **Plans the work.** Three stages, ending 30, 90 and 180 days from the date you pick. The order and the periods are our suggestion. The document states no deadline.
4. **Drafts the documents.** A Word draft for each of the 22 topics, in Arabic or English, with your company's name.
5. **Reports.** Print the report, download the register for Excel, or save the assessment as a file.

The score counts a met control as 1 and a partly met one as half. What you have not assessed counts as not met, and what does not apply is left out.

Everything stays in the browser. There is no account and no tracking.

## Command line

Needs Node 18 or later and installs nothing else.

```
npx github:SiteQ8/Saudi-Private-Sector-Controls scope --employees 85
```

| Command | What it does |
| --- | --- |
| `scope --employees 85 --revenue 40` | Your category and how many controls bind you |
| `list` | The 65 controls |
| `show 2-2` | One topic with its minimum, steps and evidence |
| `init assessment.json --name "..." --employees 85` | A new assessment file |
| `report assessment.json` | The result and what is still open |
| `plan assessment.json` | Open work in three stages |
| `docs assessment.json --out drafts` | Word drafts for the mandatory topics |
| `serve` | The tool on your own computer |

Add `--ar` for Arabic. The page and the command line read the same file.

## MCP server

Read-only, and it answers from the bundled data without opening a connection.

```json
{
  "mcpServers": {
    "ncnicc": { "command": "npx", "args": ["-y", "github:SiteQ8/Saudi-Private-Sector-Controls", "mcp"] }
  }
}
```

| Tool | What it returns |
| --- | --- |
| `ncnicc_scope` | The category for a company's size and its mandatory controls |
| `ncnicc_topics` | The 22 topics, with ECC, ISO 27001 and NIST CSF references |
| `ncnicc_topic` | One topic in full |
| `ncnicc_search` | Controls that match words in Arabic or English |
| `ncnicc_report` | Score, contradictions and plan of a saved assessment |

## Sources

| Source | Used for |
| --- | --- |
| [NCNICC-1:2025](https://nca.gov.sa/ar/regulatory-documents/controls-list/ncnicc/), NCA, December 2025 | Numbers, titles, pages and what is mandatory |
| [Schedule of violations and penalties](https://nca.gov.sa/ar/news/cybersecurity-violations/), NCA, October 2026 | The fines |

The wording of the controls is our summary and the English is an unofficial translation. The steps, the evidence, the order of the plan and the mapping to ECC-2:2024, ISO/IEC 27001:2022 and NIST CSF 2.0 are our own work. The NCA's Arabic text is the reference. See [NOTICE.md](NOTICE.md).

## Change it

The data is in `data/controls.json` and the page text in `data/ui.json`. After a change:

```
npm run build
npm test
```

## In my textbook

These controls are part of the chapter on laws and standards in [Cybersecurity in the Gulf](https://cyberingulf.3li.info/).

---

<div dir="rtl">

## بالعربية

![عشر ثوان من الأداة، تكتب منشأة مفترضة عدد موظفيها وتقيم ضوابط النسخ الاحتياطية](docs/about/flow.gif)

اعرف الضوابط الملزمة لمنشأتك من NCNICC-1:2025، ثم قيمها وجهز مستنداتها.

**[افتح الأداة](https://siteq8.github.io/Saudi-Private-Sector-Controls/)** | [شرح الأداة](https://siteq8.github.io/Saudi-Private-Sector-Controls/about/)

أصدرت الهيئة الوطنية للأمن السيبراني هذه الضوابط لمنشآت القطاع الخاص في السعودية التي لا تملك بنية تحتية وطنية حساسة، ونشرتها بالعربية فقط، وهي هنا بالعربية والإنجليزية.

### ما يلزمك منها

يكفي أن ينطبق أحد الشرطين.

| | الفئة أ، جهة كبيرة | الفئة ب، جهة صغيرة أو متوسطة |
| --- | --- | --- |
| الموظفون بدوام كامل | أكثر من 250 | من 6 إلى 249 |
| أو الإيراد السنوي بالريال | أكثر من 200 مليون | من 3 إلى 200 مليون |
| الضوابط الملزمة | 65 | 26 |
| المواضيع التي فيها ضابط ملزم | 22 | 13 |

تسري الضوابط على المنشآت التي تعممها الهيئة عليها، ولا تذكر الوثيقة فئة من لديه 250 موظفا بالضبط، لذلك تعامله الأداة بالفئة الأشد وتنبهه.

### ما تفعله الأداة

1. **تعرض ضوابطك** ومعها صفحة كل ضابط في وثيقة الهيئة وحده الأدنى إن ذكرته وخطوات البدء والأدلة.
2. **تقيمها** وتسجل المسؤول ومكان الدليل، وتنبهك إن سجلت ضابطا مطبقا وبقي شيء من حده الأدنى.
3. **ترتب العمل** على ثلاث مراحل تنتهي بعد 30 و90 و180 يوما من التاريخ الذي تختاره، والترتيب والمدد اقتراح منا لأن الوثيقة لا تذكر مهلة.
4. **تكتب المسودات** بصيغة Word لكل موضوع من المواضيع الـ22، بالعربية أو الإنجليزية وباسم منشأتك.
5. **تخرج التقرير** للطباعة والسجل لبرنامج Excel وملف التقييم لتكمله لاحقا.

يحسب المطبق كاملا والمطبق جزئيا نصفا، وما لم تقيمه يحسب غير مطبق، أما ما لا ينطبق فلا يدخل في الحساب.

يبقى كل شيء في متصفحك، فلا حساب ولا تتبع.

### سطر الأوامر وخادم MCP

أضف `--ar` إلى أي أمر من الأوامر أعلاه لتقرأ النتيجة بالعربية، وتجد إعداد خادم MCP وأدواته في القسم الإنجليزي.

### المصادر

الأرقام والعناوين والصفحات والإلزام من وثيقة الهيئة، والغرامات من جدول المخالفات والعقوبات الصادر في أكتوبر 2026، أما صياغة الضوابط والخطوات والأدلة والمقابلة مع الأطر الأخرى فمن عملنا، والمرجع هو النص العربي للهيئة.

هذه الضوابط جزء من فصل الأنظمة والمعايير في كتابي [الأمن السيبراني في الخليج العربي](https://cyberingulf.3li.info/).

</div>

---

Made by [Ali AlEnezi](https://3li.info/). MIT licence. Not affiliated with or endorsed by the NCA.
