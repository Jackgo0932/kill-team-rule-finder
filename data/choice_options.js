window.KT_CHOICE_OPTIONS = {
  "all:equipment:explosive-grenades": [
    ["破片手雷","攻擊 4｜命中 4+｜傷害 2/4｜範圍 6\"、[[blast|爆炸 2\"]]、[[saturate|集中]]。"],
    ["穿甲手雷","攻擊 4｜命中 4+｜傷害 4/5｜範圍 6\"、[[piercing|穿刺 1]]、[[saturate|集中]]。"]
  ],

  "aod:ploy:combat-doctrines": [
    ["毀滅條令","對 6\" 外敵方特工射擊時，該武器擁有[[balanced|平衡]]。"],
    ["戰術條令","對 6\" 內敵方特工射擊時，該武器擁有[[balanced|平衡]]。"],
    ["突擊條令","進行近戰或反擊時，該武器擁有[[balanced|平衡]]。"]
  ],


  "dw:ploy:mission-tactics": [
    ["隱匿","每當己方死亡守望特工對擁有隱匿命令的敵方特工進行射擊、近戰或反擊時，其武器擁有[[balanced|平衡]]。"],
    ["交戰","每當己方死亡守望特工對擁有交戰命令的敵方特工進行射擊、近戰或反擊時，其武器擁有[[balanced|平衡]]。"]
  ],

  "dw:equipment:sanctus-v-bioscryer-cuffs": [
    ["回復耐傷","該特工回復最多 D3 點失去的耐傷。"],
    ["恢復 APL","移除該特工 APL 的任意變化。"],
    ["移除指示物","移除該特工身上的 1 枚中子碎片、毒素或恐懼試劑指示物。\n\n【時序提醒】選擇移除中子碎片、毒素或恐懼試劑指示物時，直接移除該指示物；若該指示物的效果尚未到其結算時點，不會因使用此裝備而先結算其效果。"]
  ]
};


window.KT_WEAPON_PROFILES = {
  "universal-ap-grenade": {
    name: "穿甲手雷",
    en: "Krak Grenade",
    type: "遠程",
    atk: "4",
    hit: "4+",
    dmg: "4/5",
    rules: [
      ["range", "範圍 6\"", "Range 6\""],
      ["piercing", "穿刺 1", "Piercing 1"],
      "saturate"
    ]
  },
  "pm-plague-grenade": {
    name: "疫病手雷",
    en: "Plague Grenade",
    type: "遠程",
    atk: "4",
    hit: "4+",
    dmg: "2/4",
    rules: [
      ["range", "範圍 6\"", "Range 6\""],
      ["blast", "爆炸 2\"", "Blast 2\""],
      "saturate",
      "severe",
      "poison"
    ]
  },
  "spectre-sniper-overwatch": {
    name: "守望狙擊",
    en: "Sniper Overwatch",
    type: "遠程",
    atk: "4",
    hit: "3+",
    dmg: "3/3",
    rules: [
      ["devastating", "毀滅 2", "Devastating 2"],
      "heavy-dash",
      "saturate",
      "silent"
    ]
  }
};
