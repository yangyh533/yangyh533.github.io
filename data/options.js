/* ==========================================================================
 * 数据文件 A：下拉选项（设备类型 / 电压等级 / 条件项 / 选项值）
 * --------------------------------------------------------------------------
 * 本文件只放「可选项」，试验条目在 data/tests.js。
 * 改完保存、刷新页面即生效，不需要改动任何 HTML / JS。
 *
 * 为什么是 .js 而不是 .json：
 *   双击本地打开（file://）时浏览器会拦截 fetch 读取独立 .json 文件，
 *   因此数据以「一行挂载语句 + 纯 JSON 对象」的形式放在 .js 里，
 *   既保持「数据独立维护」，又保证双击 index.html 离线可用。
 *   下面 APP_DATA_OPTIONS = { ... } 里的内容就是纯 JSON，可直接搬运到 .json。
 *
 * 数据状态：可选项已按 GB 50150-2016、DL/T 596-2021 原文核对（v1.0），
 * 逐项依据见 docs/标准核对记录.md（含容量档位 1600kVA、断路器灭弧介质删去「空气」等修正）。
 * v1.1（本轮）：按两份标准章节目录补全条目，并新增 12 类设备选项
 *   （旋转电机、电抗器及消弧线圈、组合电器 GIS、隔离开关与负荷开关、套管、绝缘子、
 *     母线、电力电容器、1kV 及以下配电装置和馈电线路、1kV 以上架空电力线路、
 *     二次回路、电除尘器）；电力电缆绝缘类型增补「油纸绝缘」、接地装置类别增补
 *     「其他接地装置」。新增分类依据见 docs/标准核对记录.md 第六节。
 * ========================================================================== */

window.APP_DATA_OPTIONS = {
  "meta": {
    "version": "V0.1",
    "author": "yangyh533",
    "updated": "2026-12-26",
    "status": "verified",
    "status_label": "已核对标准数据",
    "notice": "数据依据 GB 50150-2016、DL/T 596-2021 原文核对录入，逐条依据见 docs/标准核对记录.md；V0.1 另按 DL/T 5293-2013 报告表补充 34 条交接试验条目（见 docs/报告格式来源记录.md）",
    "data_owner": "数据维护：简榕晓（标准内容）／ 产品：凌亿仁",
    "standards": [
      {
        "id": "GB 50150-2016",
        "name": "电气装置安装工程 电气设备交接试验标准",
        "year": "2016",
        "type": "handover",
        "type_label": "交接试验",
        "source_file": "GB50150-2016电气装置安装工程电气设备交接试验标准.pdf"
      },
      {
        "id": "DL/T 596-2021",
        "name": "电力设备预防性试验规程",
        "year": "2021",
        "type": "preventive",
        "type_label": "预防性试验",
        "source_file": "DLT 596-2021 电力设备预防性试验规程(公众号：基建资料下载吧).pdf"
      },
      {
        "id": "DL/T 5293-2013",
        "name": "电气装置安装工程 电气设备交接试验报告统一格式",
        "year": "2013",
        "type": "handover",
        "type_label": "交接试验（报告格式）",
        "source_file": "DLT 5293-2013 电气装置安装工程电气设备交接试验报告统一格式.pdf"
      },
      {
        "id": "SH/T 3543-2017 附录E",
        "name": "SH/T 3543-2017 附录E 电气安装工程施工用表（SH/T 3543—G501～G527）",
        "year": "2017",
        "type": "handover",
        "type_label": "交接试验（记录表格）",
        "source_file": "预防性试验报告格式.pdf"
      }
    ],
    "not_covered": [
      "高压开关柜（DL/T 596-2021 9.10 表32，网站未单列分类）",
      "电子式互感器、组合互感器、交流励磁机、SF₆ 分段器与重合器",
      "并联电容器装置、串联补偿装置（DL/T 596-2021 第21、22章，网站未单列分类）",
      "高压直流电缆（DL/T 596-2021 23.4 表76）",
      "电压档位 66kV、330kV、500kV、750kV 与直流电压等级"
    ],
    "not_covered_voltages": [
      "66kV",
      "330kV",
      "500kV",
      "750kV",
      "直流电压等级"
    ]
  },

  "devices": [
    {
      "id": "transformer",
      "label": "变压器",
      "voltage_agnostic": false,
      "voltages": [
        { "value": "10kV", "label": "10kV" },
        { "value": "35kV", "label": "35kV" },
        { "value": "110kV", "label": "110kV" },
        { "value": "220kV", "label": "220kV" }
      ],
      "conditions": [
        {
          "id": "insulation",
          "label": "绝缘（冷却）方式",
          "required": true,
          "options": [
            { "value": "oil", "label": "油浸式" },
            { "value": "dry", "label": "干式" }
          ]
        },
        {
          "id": "capacity",
          "label": "容量档位",
          "required": true,
          "options": [
            { "value": "s", "label": "≤1600kVA" },
            { "value": "l", "label": "＞1600kVA" }
          ]
        }
      ]
    },
    {
      "id": "breaker",
      "label": "断路器",
      "voltage_agnostic": false,
      "voltages": [
        { "value": "10kV", "label": "10kV" },
        { "value": "35kV", "label": "35kV" },
        { "value": "110kV", "label": "110kV" },
        { "value": "220kV", "label": "220kV" }
      ],
      "conditions": [
        {
          "id": "arc",
          "label": "灭弧介质",
          "required": true,
          "options": [
            { "value": "sf6", "label": "SF₆" },
            { "value": "vacuum", "label": "真空" },
            { "value": "oil", "label": "油" }
          ]
        }
      ]
    },
    {
      "id": "instrument-transformer",
      "label": "互感器",
      "voltage_agnostic": false,
      "voltages": [
        { "value": "10kV", "label": "10kV" },
        { "value": "35kV", "label": "35kV" },
        { "value": "110kV", "label": "110kV" },
        { "value": "220kV", "label": "220kV" }
      ],
      "conditions": [
        {
          "id": "kind",
          "label": "类别",
          "required": true,
          "options": [
            { "value": "ct", "label": "电流互感器" },
            { "value": "pt", "label": "电压互感器" }
          ]
        },
        {
          "id": "insulation",
          "label": "绝缘类型",
          "required": true,
          "options": [
            { "value": "oil", "label": "油浸式" },
            { "value": "dry", "label": "干式" },
            { "value": "sf6", "label": "SF₆" },
            { "value": "capacitor", "label": "电容式" }
          ]
        }
      ]
    },
    {
      "id": "power-cable",
      "label": "电力电缆",
      "voltage_agnostic": false,
      "voltages": [
        { "value": "10kV", "label": "10kV" },
        { "value": "35kV", "label": "35kV" },
        { "value": "110kV", "label": "110kV" }
      ],
      "conditions": [
        {
          "id": "insulation",
          "label": "绝缘类型",
          "required": true,
          "options": [
            { "value": "xlpe", "label": "交联聚乙烯" },
            { "value": "pvc", "label": "聚氯乙烯" },
            { "value": "rubber", "label": "橡皮" },
            { "value": "paper", "label": "油纸绝缘" },
            { "value": "oilfilled", "label": "自容式充油" }
          ]
        }
      ]
    },
    {
      "id": "arrester",
      "label": "避雷器",
      "voltage_agnostic": false,
      "voltages": [
        { "value": "10kV", "label": "10kV" },
        { "value": "35kV", "label": "35kV" },
        { "value": "110kV", "label": "110kV" },
        { "value": "220kV", "label": "220kV" }
      ],
      "conditions": [
        {
          "id": "kind",
          "label": "类型",
          "required": true,
          "options": [
            { "value": "moa", "label": "无间隙金属氧化物" },
            { "value": "gapped", "label": "带间隙金属氧化物" },
            { "value": "valve", "label": "阀式" },
            { "value": "line", "label": "线路型" }
          ]
        }
      ]
    },
    {
      "id": "grounding",
      "label": "接地装置",
      "voltage_agnostic": true,
      "voltages": [
        { "value": "na", "label": "不区分电压等级" }
      ],
      "conditions": [
        {
          "id": "kind",
          "label": "类别",
          "required": true,
          "options": [
            { "value": "substation", "label": "变电站接地网" },
            { "value": "tower", "label": "杆塔接地" },
            { "value": "rod", "label": "独立避雷针（线）接地" },
            { "value": "other", "label": "其他接地装置（1kV 以下设备、微波站、储罐、集中接地等）" }
          ]
        }
      ]
    },
    {
      "id": "rotating-machine",
      "label": "旋转电机",
      "voltage_agnostic": true,
      "voltages": [
        { "value": "na", "label": "不区分电压等级" }
      ],
      "conditions": [
        {
          "id": "kind",
          "label": "类别",
          "required": true,
          "options": [
            { "value": "generator", "label": "同步发电机及调相机" },
            { "value": "motor", "label": "交流电动机" },
            { "value": "dc", "label": "直流电机" },
            { "value": "mif", "label": "中频发电机" }
          ]
        }
      ]
    },
    {
      "id": "reactor",
      "label": "电抗器及消弧线圈",
      "voltage_agnostic": false,
      "voltages": [
        { "value": "10kV", "label": "10kV" },
        { "value": "35kV", "label": "35kV" },
        { "value": "110kV", "label": "110kV" }
      ],
      "conditions": [
        {
          "id": "kind",
          "label": "类别",
          "required": true,
          "options": [
            { "value": "reactor", "label": "电抗器（干式 / 油浸式）" },
            { "value": "arc", "label": "消弧线圈" }
          ]
        }
      ]
    },
    {
      "id": "gis",
      "label": "组合电器（GIS）",
      "voltage_agnostic": false,
      "voltages": [
        { "value": "10kV", "label": "10kV" },
        { "value": "35kV", "label": "35kV" },
        { "value": "110kV", "label": "110kV" },
        { "value": "220kV", "label": "220kV" }
      ],
      "conditions": [
        {
          "id": "kind",
          "label": "型式",
          "required": true,
          "options": [
            { "value": "sf6", "label": "SF₆ 封闭式组合电器" }
          ]
        }
      ]
    },
    {
      "id": "disconnector",
      "label": "隔离开关、负荷开关及高压熔断器",
      "voltage_agnostic": false,
      "voltages": [
        { "value": "10kV", "label": "10kV" },
        { "value": "35kV", "label": "35kV" },
        { "value": "110kV", "label": "110kV" },
        { "value": "220kV", "label": "220kV" }
      ],
      "conditions": [
        {
          "id": "kind",
          "label": "类别",
          "required": true,
          "options": [
            { "value": "disconnect", "label": "隔离开关及接地开关" },
            { "value": "loadbreak", "label": "负荷开关" },
            { "value": "fuse", "label": "高压限流熔断器" }
          ]
        }
      ]
    },
    {
      "id": "bushing",
      "label": "套管",
      "voltage_agnostic": false,
      "voltages": [
        { "value": "10kV", "label": "10kV" },
        { "value": "35kV", "label": "35kV" },
        { "value": "110kV", "label": "110kV" },
        { "value": "220kV", "label": "220kV" }
      ],
      "conditions": [
        {
          "id": "kind",
          "label": "主绝缘类型",
          "required": true,
          "options": [
            { "value": "oilpaper", "label": "油浸纸、胶浸纸、胶粘纸类" },
            { "value": "resin", "label": "浇铸或模塑树脂、胶浸纤维等" },
            { "value": "sf6", "label": "SF₆ 气体绝缘" }
          ]
        }
      ]
    },
    {
      "id": "insulator",
      "label": "绝缘子",
      "voltage_agnostic": false,
      "voltages": [
        { "value": "10kV", "label": "10kV" },
        { "value": "35kV", "label": "35kV" },
        { "value": "110kV", "label": "110kV" },
        { "value": "220kV", "label": "220kV" }
      ],
      "conditions": [
        {
          "id": "kind",
          "label": "型式",
          "required": true,
          "options": [
            { "value": "suspension", "label": "悬式绝缘子" },
            { "value": "post", "label": "支柱绝缘子" }
          ]
        }
      ]
    },
    {
      "id": "busbar",
      "label": "母线",
      "voltage_agnostic": false,
      "voltages": [
        { "value": "10kV", "label": "10kV" },
        { "value": "35kV", "label": "35kV" },
        { "value": "110kV", "label": "110kV" },
        { "value": "220kV", "label": "220kV" }
      ],
      "conditions": [
        {
          "id": "kind",
          "label": "型式",
          "required": true,
          "options": [
            { "value": "enclosed", "label": "封闭母线" },
            { "value": "ordinary", "label": "一般母线" }
          ]
        }
      ]
    },
    {
      "id": "power-capacitor",
      "label": "电力电容器",
      "voltage_agnostic": false,
      "voltages": [
        { "value": "10kV", "label": "10kV" },
        { "value": "35kV", "label": "35kV" },
        { "value": "110kV", "label": "110kV" },
        { "value": "220kV", "label": "220kV" }
      ],
      "conditions": [
        {
          "id": "kind",
          "label": "类别",
          "required": true,
          "options": [
            { "value": "shunt", "label": "并联电容器" },
            { "value": "coupler", "label": "耦合电容器" },
            { "value": "breaker-cap", "label": "断路器电容器" }
          ]
        }
      ]
    },
    {
      "id": "lv-distribution",
      "label": "1kV 及以下配电装置和馈电线路",
      "voltage_agnostic": true,
      "voltages": [
        { "value": "na", "label": "不区分电压等级" }
      ],
      "conditions": [
        {
          "id": "kind",
          "label": "类别",
          "required": true,
          "options": [
            { "value": "switchboard", "label": "配电装置（配电盘 / 柜 / 台）" },
            { "value": "wiring", "label": "馈电线路（电力布线）" }
          ]
        }
      ]
    },
    {
      "id": "overhead-line",
      "label": "1kV 以上架空电力线路",
      "voltage_agnostic": false,
      "voltages": [
        { "value": "10kV", "label": "10kV" },
        { "value": "35kV", "label": "35kV" },
        { "value": "110kV", "label": "110kV" },
        { "value": "220kV", "label": "220kV" }
      ],
      "conditions": [
        {
          "id": "kind",
          "label": "类别",
          "required": true,
          "options": [
            { "value": "line", "label": "架空电力线路（含杆塔）" }
          ]
        }
      ]
    },
    {
      "id": "secondary-circuit",
      "label": "二次回路",
      "voltage_agnostic": true,
      "voltages": [
        { "value": "na", "label": "不区分电压等级" }
      ],
      "conditions": [
        {
          "id": "kind",
          "label": "类别",
          "required": true,
          "options": [
            { "value": "control", "label": "控制及信号回路 / 小母线" }
          ]
        }
      ]
    },
    {
      "id": "precipitator",
      "label": "电除尘器",
      "voltage_agnostic": true,
      "voltages": [
        { "value": "na", "label": "不区分电压等级" }
      ],
      "conditions": [
        {
          "id": "kind",
          "label": "部位",
          "required": true,
          "options": [
            { "value": "body", "label": "本体（电场、绝缘件及接地）" },
            { "value": "rectifier", "label": "高压整流变压器" }
          ]
        }
      ]
    }
  ]
};
