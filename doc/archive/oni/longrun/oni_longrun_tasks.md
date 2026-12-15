# 缺氧长线任务离线索引

起始任务为 `d353d5d4-a088-440e-b378-895135c760c7`。本报告只含该 UUID 及之后可匹配的本机任务输出。

## 阶段用量

仅汇总有记录的调用。缓存是输入的一部分。同一任务的游戏秒只在各角色内去重，两个角色的秒数不能相加。无审核记录的阶段不列审核行。

| 阶段 | 角色 | 有记录任务 | 调用 | 输入 | 缓存 | 输出 | 现实毫秒 | 所属任务游戏秒 |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 阶段一 | 助手 | 177 | 230 | 2819984 | 1267456 | 40100 | 1456155 | 0.0（1 个任务未记录） |
| 阶段一 | 审核 | 25 | 25 | 224683 | 137728 | 4526 | 150895 | 0.0 |
| 阶段二 | 助手 | 4 | 5 | 66059 | 21120 | 1506 | 41329 | 0.0 |
| 阶段二 | 审核 | 4 | 4 | 32967 | 21376 | 515 | 20686 | 0.0 |

## 任务

| 时间 | 阶段 | 任务文件 | TASK UUID | 世界/周期/起始秒 | 助手用量记录 | 证据 |
|---|---|---|---|---|---:|---|
| 2026-12-13T16:00:03.580Z | 阶段一 | draft | `d353d5d4-a088-440e-b378-895135c760c7` | world 未知, cycle 未知, 未知 | 6 | .bin/longrun/draft.out、.bin/oni_helper/d353d5d4-a088-440e-b378-895135c760c7.jsonl |
| 2026-12-13T16:02:12.967Z | 阶段一 | opening | `dafd0808-ba67-47c6-8279-42895f21348a` | world 0, cycle 1, 53.1 | 1 | .bin/longrun/opening.out、.bin/oni_helper/dafd0808-ba67-47c6-8279-42895f21348a.jsonl |
| 2026-12-13T16:02:52.814Z | 阶段一 | dig1 | `e7bc77ae-976b-4c6b-ab92-b1a658e506e8` | world 0, cycle 1, 53.1 | 1 | .bin/longrun/dig1.out、.bin/oni_helper/e7bc77ae-976b-4c6b-ab92-b1a658e506e8.jsonl |
| 2026-12-13T16:04:47.877Z | 阶段一 | dig2 | `b201e99e-bdf1-4592-8e42-ea749cd2eb3e` | world 0, cycle 1, 53.1 | 1 | .bin/longrun/dig2.out、.bin/oni_helper/b201e99e-bdf1-4592-8e42-ea749cd2eb3e.jsonl |
| 2026-12-13T16:05:42.629Z | 阶段一 | beds | `dfb0110b-b1c4-4ccb-aa16-28d81e94ad1a` | world 0, cycle 1, 98.2 | 1 | .bin/longrun/beds.out、.bin/oni_helper/dfb0110b-b1c4-4ccb-aa16-28d81e94ad1a.jsonl |
| 2026-12-13T16:06:50.821Z | 阶段一 | water1 | `f379cfb6-893f-4720-9e7a-e3c6a02e47f0` | world 0, cycle 1, 176.5 | 1 | .bin/longrun/water1.out、.bin/oni_helper/f379cfb6-893f-4720-9e7a-e3c6a02e47f0.jsonl |
| 2026-12-13T16:08:07.401Z | 阶段一 | water2 | `cf18e7eb-124c-4357-97c0-90465da7e291` | world 0, cycle 1, 271.6 | 1 | .bin/longrun/water2.out、.bin/oni_helper/cf18e7eb-124c-4357-97c0-90465da7e291.jsonl |
| 2026-12-13T16:09:00.915Z | 阶段一 | copper1 | `2e0e02b4-60ed-4e04-8db4-02279e0db922` | world 0, cycle 1, 328.8 | 1 | .bin/longrun/copper1.out、.bin/oni_helper/2e0e02b4-60ed-4e04-8db4-02279e0db922.jsonl |
| 2026-12-13T16:09:26.032Z | 阶段一 | utility1 | `f9e0263f-c60d-4275-8256-e32dca3fcce5` | world 0, cycle 1, 328.8 | 1 | .bin/longrun/utility1.out、.bin/oni_helper/f9e0263f-c60d-4275-8256-e32dca3fcce5.jsonl |
| 2026-12-13T16:10:28.296Z | 阶段一 | power1 | `fc43b103-03d4-43ad-8583-513142e1c58f` | world 0, cycle 1, 406.8 | 1 | .bin/longrun/power1.out、.bin/oni_helper/fc43b103-03d4-43ad-8583-513142e1c58f.jsonl |
| 2026-12-13T16:11:25.409Z | 阶段一 | power2 | `134b336a-4bab-4eb4-acc0-cd13a21c196c` | world 0, cycle 1, 460.8 | 1 | .bin/longrun/power2.out、.bin/oni_helper/134b336a-4bab-4eb4-acc0-cd13a21c196c.jsonl |
| 2026-12-13T16:15:17.328Z | 阶段一 | san1 | `d312f1f3-a34b-43bb-8512-68b14b6fcc2a` | world 0, cycle 1, 595.8 | 1 | .bin/longrun/san1.out、.bin/oni_helper/d312f1f3-a34b-43bb-8512-68b14b6fcc2a.jsonl |
| 2026-12-13T16:17:06.240Z | 阶段一 | power3 | `ddcbd689-92b7-49de-8d71-b34f205d6caa` | world 0, cycle 2, 791.8 | 1 | .bin/longrun/power3.out、.bin/oni_helper/ddcbd689-92b7-49de-8d71-b34f205d6caa.jsonl |
| 2026-12-13T16:18:38.569Z | 阶段一 | power4 | `7767b3fb-1f28-48c3-acf5-6b83c0b20e33` | world 0, cycle 2, 983.1 | 1 | .bin/longrun/power4.out、.bin/oni_helper/7767b3fb-1f28-48c3-acf5-6b83c0b20e33.jsonl |
| 2026-12-13T16:20:12.949Z | 阶段一 | farm1 | `2a78808a-bb13-4aeb-8db5-228a522f9e34` | world 0, cycle 2, 1172.4 | 1 | .bin/longrun/farm1.out、.bin/oni_helper/2a78808a-bb13-4aeb-8db5-228a522f9e34.jsonl |
| 2026-12-13T16:21:55.742Z | 阶段一 | farm2 | `93c18e2e-ac2f-4cf4-bc02-c98cb51d7e83` | world 0, cycle 3, 1363.1 | 1 | .bin/longrun/farm2.out、.bin/oni_helper/93c18e2e-ac2f-4cf4-bc02-c98cb51d7e83.jsonl |
| 2026-12-13T16:24:21.221Z | 阶段一 | farm3 | `a13d971f-72fb-44fd-b8a5-3744f67201b0` | world 0, cycle 3, 1620.6 | 1 | .bin/longrun/farm3.out、.bin/oni_helper/a13d971f-72fb-44fd-b8a5-3744f67201b0.jsonl |
| 2026-12-13T16:24:37.804Z | 阶段一 | farm4 | `570f2be9-3482-42dc-b142-98de3f6d1bac` | world 0, cycle 3, 1620.6 | 1 | .bin/longrun/farm4.out、.bin/oni_helper/570f2be9-3482-42dc-b142-98de3f6d1bac.jsonl |
| 2026-12-13T16:26:19.034Z | 阶段一 | farm5 | `d321910f-8f7b-4b0d-9444-25cb0343c335` | world 0, cycle 4, 1832.9 | 1 | .bin/longrun/farm5.out、.bin/oni_helper/d321910f-8f7b-4b0d-9444-25cb0343c335.jsonl |
| 2026-12-13T16:26:44.499Z | 阶段一 | farm6 | `3bba9b2c-a363-43a4-b47d-19ae5d5d04cd` | world 0, cycle 4, 1832.9 | 1 | .bin/longrun/farm6.out、.bin/oni_helper/3bba9b2c-a363-43a4-b47d-19ae5d5d04cd.jsonl |
| 2026-12-13T16:28:24.678Z | 阶段一 | farm7 | `4b29c25c-edd3-42b9-b276-9a1cb7ad86ec` | world 0, cycle 4, 2063.8 | 1 | .bin/longrun/farm7.out、.bin/oni_helper/4b29c25c-edd3-42b9-b276-9a1cb7ad86ec.jsonl |
| 2026-12-13T16:32:42.696Z | 阶段一 | farm8 | `ea85ca46-9927-4a53-96d5-3e0f74bc4077` | world 0, cycle 4, 2280.3 | 1 | .bin/longrun/farm8.out、.bin/oni_helper/ea85ca46-9927-4a53-96d5-3e0f74bc4077.jsonl |
| 2026-12-13T16:34:31.119Z | 阶段一 | farm9 | `3448e12a-0a28-4c79-8298-45ae45014402` | world 0, cycle 5, 2468.1 | 1 | .bin/longrun/farm9.out、.bin/oni_helper/3448e12a-0a28-4c79-8298-45ae45014402.jsonl |
| 2026-12-13T16:39:39.273Z | 阶段一 | verify1 | `207d3f0c-fa07-4d6d-9863-2038d42aebf4` | world 0, cycle 5, 2893.1 | 1 | .bin/longrun/verify1.out、.bin/oni_helper/207d3f0c-fa07-4d6d-9863-2038d42aebf4.jsonl |
| 2026-12-13T16:40:08.754Z | 阶段一 | west1 | `db5668b7-49c4-437b-8a83-0f1064406f56` | world 0, cycle 5, 2893.1 | 1 | .bin/longrun/west1.out、.bin/oni_helper/db5668b7-49c4-437b-8a83-0f1064406f56.jsonl |
| 2026-12-13T16:42:33.353Z | 阶段一 | west2 | `51a25116-95b4-4add-9f43-aac399e4c57c` | world 0, cycle 6, 3075.7 | 1 | .bin/longrun/west2.out、.bin/oni_helper/51a25116-95b4-4add-9f43-aac399e4c57c.jsonl |
| 2026-12-13T16:44:11.133Z | 阶段一 | skills1 | `90c5c0ab-0f8d-47e8-a048-2152d6e0225d` | world 0, cycle 6, 3291.0 | 1 | .bin/longrun/skills1.out、.bin/oni_helper/90c5c0ab-0f8d-47e8-a048-2152d6e0225d.jsonl |
| 2026-12-13T16:44:46.166Z | 阶段一 | north1 | `9f71bd6c-3ed0-4d45-b429-e6dcd2a68b31` | world 0, cycle 6, 3291.0 | 1 | .bin/longrun/north1.out、.bin/oni_helper/9f71bd6c-3ed0-4d45-b429-e6dcd2a68b31.jsonl |
| 2026-12-13T16:46:48.312Z | 阶段一 | utility2 | `708e5c0d-ce49-4df7-8fd7-831b7d0e5190` | world 0, cycle 6, 3553.9 | 1 | .bin/longrun/utility2.out、.bin/oni_helper/708e5c0d-ce49-4df7-8fd7-831b7d0e5190.jsonl |
| 2026-12-13T16:49:27.432Z | 阶段一 | air1 | `17dc904d-4dd8-451c-a87a-1b4d8d98c1d5` | world 0, cycle 7, 3875.0 | 1 | .bin/longrun/air1.out、.bin/oni_helper/17dc904d-4dd8-451c-a87a-1b4d8d98c1d5.jsonl |
| 2026-12-13T16:49:52.917Z | 阶段一 | air2 | `4908c5f3-ce48-48fe-8ce8-8db826ddb5b8` | world 0, cycle 7, 3875.0 | 1 | .bin/longrun/air2.out、.bin/oni_helper/4908c5f3-ce48-48fe-8ce8-8db826ddb5b8.jsonl |
| 2026-12-13T16:52:10.106Z | 阶段一 | san2 | `78c4ca91-0e65-4801-943c-cc1760965916` | world 0, cycle 7, 4186.4 | 1 | .bin/longrun/san2.out、.bin/oni_helper/78c4ca91-0e65-4801-943c-cc1760965916.jsonl |
| 2026-12-13T16:52:43.973Z | 阶段一 | water3 | `ee035ffb-965c-452f-9c63-9f02c8b6a9b3` | world 0, cycle 7, 4186.4 | 1 | .bin/longrun/water3.out、.bin/oni_helper/ee035ffb-965c-452f-9c63-9f02c8b6a9b3.jsonl |
| 2026-12-13T16:54:32.711Z | 阶段一 | water4 | `01dcd500-4901-4faf-9afa-3f3bcf7cb1e3` | world 0, cycle 8, 4393.9 | 1 | .bin/longrun/water4.out、.bin/oni_helper/01dcd500-4901-4faf-9afa-3f3bcf7cb1e3.jsonl |
| 2026-12-13T16:56:16.540Z | 阶段一 | san3 | `4cc9893d-6733-48c4-93a7-45af3724b7d8` | world 0, cycle 8, 4638.2 | 1 | .bin/longrun/san3.out、.bin/oni_helper/4cc9893d-6733-48c4-93a7-45af3724b7d8.jsonl |
| 2026-12-13T16:56:48.572Z | 阶段一 | san4 | `d5757fd0-7322-47e1-96bd-77ac5120e28d` | world 0, cycle 8, 4638.2 | 1 | .bin/longrun/san4.out、.bin/oni_helper/d5757fd0-7322-47e1-96bd-77ac5120e28d.jsonl |
| 2026-12-13T16:58:26.358Z | 阶段一 | spom1 | `dd82165f-cf10-4396-bfe6-679a24de729b` | world 0, cycle 9, 4816.0 | 1 | .bin/longrun/spom1.out、.bin/oni_helper/dd82165f-cf10-4396-bfe6-679a24de729b.jsonl |
| 2026-12-13T16:58:55.604Z | 阶段一 | spom2 | `c7313291-1a5f-4d37-adcd-9ecbc1f3f749` | world 0, cycle 9, 4816.0 | 1 | .bin/longrun/spom2.out、.bin/oni_helper/c7313291-1a5f-4d37-adcd-9ecbc1f3f749.jsonl |
| 2026-12-13T17:02:34.465Z | 阶段一 | food1 | `fcacb38b-3072-4fd7-a7d8-b849cc2fae00` | world 0, cycle 9, 5194.3 | 1 | .bin/longrun/food1.out、.bin/oni_helper/fcacb38b-3072-4fd7-a7d8-b849cc2fae00.jsonl |
| 2026-12-13T17:03:01.951Z | 阶段一 | spom3 | `38957ce1-601c-4696-a05c-28d3e4cf7ff8` | world 0, cycle 9, 5194.3 | 1 | .bin/longrun/spom3.out、.bin/oni_helper/38957ce1-601c-4696-a05c-28d3e4cf7ff8.jsonl |
| 2026-12-13T17:03:17.598Z | 阶段一 | spom4 | `3ef9689a-3c9f-49a4-896a-973d06586718` | world 0, cycle 9, 5194.3 | 1 | .bin/longrun/spom4.out、.bin/oni_helper/3ef9689a-3c9f-49a4-896a-973d06586718.jsonl |
| 2026-12-13T17:03:47.915Z | 阶段一 | spom5 | `4154468b-33de-4c3b-b408-08019909a7d8` | world 0, cycle 9, 5194.3 | 1 | .bin/longrun/spom5.out、.bin/oni_helper/4154468b-33de-4c3b-b408-08019909a7d8.jsonl |
| 2026-12-13T17:05:46.701Z | 阶段一 | food2 | `77e5cc64-49a1-4f76-a7dc-f884b38f87d4` | world 0, cycle 10, 5460.4 | 1 | .bin/longrun/food2.out、.bin/oni_helper/77e5cc64-49a1-4f76-a7dc-f884b38f87d4.jsonl |
| 2026-12-13T17:06:12.719Z | 阶段一 | spom6 | `a2b52e07-019e-400e-b86b-92b3055bde08` | world 0, cycle 10, 5460.4 | 1 | .bin/longrun/spom6.out、.bin/oni_helper/a2b52e07-019e-400e-b86b-92b3055bde08.jsonl |
| 2026-12-13T17:06:37.339Z | 阶段一 | spom7 | `863d8795-cd45-44f3-b66e-7e014ed2c0a8` | world 0, cycle 10, 5460.4 | 1 | .bin/longrun/spom7.out、.bin/oni_helper/863d8795-cd45-44f3-b66e-7e014ed2c0a8.jsonl |
| 2026-12-13T17:07:04.138Z | 阶段一 | spom8 | `83627ad0-326f-4b8a-a046-f4769cabf2f6` | world 0, cycle 10, 5460.4 | 1 | .bin/longrun/spom8.out、.bin/oni_helper/83627ad0-326f-4b8a-a046-f4769cabf2f6.jsonl |
| 2026-12-13T17:07:50.077Z | 阶段一 | spom9 | `c7163b1c-617b-4e7c-8450-8d722e8e49f4` | world 0, cycle 10, 5460.4 | 1 | .bin/longrun/spom9.out、.bin/oni_helper/c7163b1c-617b-4e7c-8450-8d722e8e49f4.jsonl |
| 2026-12-13T17:08:13.664Z | 阶段一 | air3 | `64b1ea3c-3755-4fd5-9942-d463a2327b18` | world 0, cycle 10, 5460.4 | 1 | .bin/longrun/air3.out、.bin/oni_helper/64b1ea3c-3755-4fd5-9942-d463a2327b18.jsonl |
| 2026-12-13T17:11:14.471Z | 阶段一 | spom10 | `d5699b1f-c5c9-4eaa-a06c-cc3e3ba7ba8d` | world 0, cycle 10, 5791.3 | 1 | .bin/longrun/spom10.out、.bin/oni_helper/d5699b1f-c5c9-4eaa-a06c-cc3e3ba7ba8d.jsonl |
| 2026-12-13T17:11:29.890Z | 阶段一 | spom11 | `ca4f247f-13ca-4768-9141-661bc6a8b4c4` | world 0, cycle 10, 5791.3 | 1 | .bin/longrun/spom11.out、.bin/oni_helper/ca4f247f-13ca-4768-9141-661bc6a8b4c4.jsonl |
| 2026-12-13T17:12:12.839Z | 阶段一 | spom12 | `e0987b01-41fc-4766-8381-03e43d65ad87` | world 0, cycle 10, 5871.3 | 1 | .bin/longrun/spom12.out、.bin/oni_helper/e0987b01-41fc-4766-8381-03e43d65ad87.jsonl |
| 2026-12-13T17:13:25.540Z | 阶段一 | dine1 | `d51052c7-0a83-40e7-856b-0db6d90225cc` | world 0, cycle 11, 6040.6 | 1 | .bin/longrun/dine1.out、.bin/oni_helper/d51052c7-0a83-40e7-856b-0db6d90225cc.jsonl |
| 2026-12-13T17:13:53.756Z | 阶段一 | air4 | `0c903d25-cb24-48e3-a3bf-3614e1991f96` | world 0, cycle 11, 6040.6 | 1 | .bin/longrun/air4.out、.bin/oni_helper/0c903d25-cb24-48e3-a3bf-3614e1991f96.jsonl |
| 2026-12-13T17:15:44.440Z | 阶段一 | air5 | `915ece3f-005f-414a-b991-ef6dbfa2cd60` | world 0, cycle 11, 6266.5 | 1 | .bin/longrun/air5.out、.bin/oni_helper/915ece3f-005f-414a-b991-ef6dbfa2cd60.jsonl |
| 2026-12-13T17:16:14.573Z | 阶段一 | energy1 | `bf76f74a-09f9-4bbb-8511-bb34d7ae500c` | world 0, cycle 11, 6266.5 | 1 | .bin/longrun/energy1.out、.bin/oni_helper/bf76f74a-09f9-4bbb-8511-bb34d7ae500c.jsonl |
| 2026-12-13T17:17:48.754Z | 阶段一 | food3 | `fe7791a9-e13f-4e48-940a-cd4f8222cd14` | world 0, cycle 11, 6460.5 | 1 | .bin/longrun/food3.out、.bin/oni_helper/fe7791a9-e13f-4e48-940a-cd4f8222cd14.jsonl |
| 2026-12-13T17:19:32.619Z | 阶段一 | spom13 | `ff8a5722-ddc7-49a6-889d-aab59cbb560e` | world 0, cycle 12, 6697.6 | 1 | .bin/longrun/spom13.out、.bin/oni_helper/ff8a5722-ddc7-49a6-889d-aab59cbb560e.jsonl |
| 2026-12-13T17:19:51.167Z | 阶段一 | food4 | `cf89ddd6-2b07-4a4d-887f-cfafd8c1d03a` | world 0, cycle 12, 6697.6 | 1 | .bin/longrun/food4.out、.bin/oni_helper/cf89ddd6-2b07-4a4d-887f-cfafd8c1d03a.jsonl |
| 2026-12-13T17:20:15.700Z | 阶段一 | food5 | `ee8271c1-343a-47bd-923c-1bd3c283dbb8` | world 0, cycle 12, 6697.6 | 1 | .bin/longrun/food5.out、.bin/oni_helper/ee8271c1-343a-47bd-923c-1bd3c283dbb8.jsonl |
| 2026-12-13T17:22:15.049Z | 阶段一 | food6 | `616b0489-709f-4ff4-b79e-12d527bfb9bb` | world 0, cycle 12, 6991.6 | 1 | .bin/longrun/food6.out、.bin/oni_helper/616b0489-709f-4ff4-b79e-12d527bfb9bb.jsonl |
| 2026-12-13T17:24:48.224Z | 阶段一 | food7 | `6fef0ee8-ec60-4814-a992-1bc1cd655fe4` | world 0, cycle 12, 7157.8 | 1 | .bin/longrun/food7.out、.bin/oni_helper/6fef0ee8-ec60-4814-a992-1bc1cd655fe4.jsonl |
| 2026-12-13T17:25:46.295Z | 阶段一 | food8 | `b9309f88-2890-450a-a8ce-27cba99dbf58` | world 0, cycle 13, 7286.4 | 1 | .bin/longrun/food8.out、.bin/oni_helper/b9309f88-2890-450a-a8ce-27cba99dbf58.jsonl |
| 2026-12-13T17:28:18.164Z | 阶段一 | mine1 | `7e80f6b0-209f-4fb6-a207-03822ec715cb` | world 0, cycle 13, 7286.4 | 1 | .bin/longrun/mine1.out、.bin/oni_helper/7e80f6b0-209f-4fb6-a207-03822ec715cb.jsonl |
| 2026-12-13T17:29:27.932Z | 阶段一 | mine2 | `d06646c1-3308-4745-9ef9-2bdd5c54c197` | world 0, cycle 13, 7430.4 | 1 | .bin/longrun/mine2.out、.bin/oni_helper/d06646c1-3308-4745-9ef9-2bdd5c54c197.jsonl |
| 2026-12-13T17:34:27.597Z | 阶段一 | food9 | `35ab61e5-77d4-4d14-95ed-59d59e21dd39` | world 0, cycle 14, 8045.5 | 1 | .bin/longrun/food9.out、.bin/oni_helper/35ab61e5-77d4-4d14-95ed-59d59e21dd39.jsonl |
| 2026-12-13T17:34:44.579Z | 阶段一 | h2baffle | `f8e47f80-9a5c-4e55-a945-0dcb2f7b5b24` | world 0, cycle 14, 8045.5 | 1 | .bin/longrun/h2baffle.out、.bin/oni_helper/f8e47f80-9a5c-4e55-a945-0dcb2f7b5b24.jsonl |
| 2026-12-13T17:35:13.793Z | 阶段一 | mine3 | `4913274c-00b8-450d-b190-12c53145966f` | world 0, cycle 14, 8045.5 | 1 | .bin/longrun/mine3.out、.bin/oni_helper/4913274c-00b8-450d-b190-12c53145966f.jsonl |
| 2026-12-13T17:35:58.978Z | 阶段一 | mine4 | `60abead2-6674-4265-b9d8-d949e406e073` | world 0, cycle 14, 8045.5 | 1 | .bin/longrun/mine4.out、.bin/oni_helper/60abead2-6674-4265-b9d8-d949e406e073.jsonl |
| 2026-12-13T17:36:57.209Z | 阶段一 | mine5 | `47ef4382-50e1-41df-aa9d-ce4db1859b9e` | world 0, cycle 14, 8045.5 | 1 | .bin/longrun/mine5.out、.bin/oni_helper/47ef4382-50e1-41df-aa9d-ce4db1859b9e.jsonl |
| 2026-12-13T17:37:21.825Z | 阶段一 | mine6 | `20bb073d-aaa2-4caf-a5ed-74b8d3884da4` | world 0, cycle 14, 8045.5 | 1 | .bin/longrun/mine6.out、.bin/oni_helper/20bb073d-aaa2-4caf-a5ed-74b8d3884da4.jsonl |
| 2026-12-13T17:39:22.938Z | 阶段一 | mine7 | `aa444f8e-1b23-4760-8df2-d7ecb5715ae1` | world 0, cycle 14, 8311.3 | 1 | .bin/longrun/mine7.out、.bin/oni_helper/aa444f8e-1b23-4760-8df2-d7ecb5715ae1.jsonl |
| 2026-12-13T17:39:58.808Z | 阶段一 | farm10 | `66b8e170-73fe-4a02-97ed-bf24a4e5a293` | world 0, cycle 14, 8311.3 | 1 | .bin/longrun/farm10.out、.bin/oni_helper/66b8e170-73fe-4a02-97ed-bf24a4e5a293.jsonl |
| 2026-12-13T17:44:32.972Z | 阶段一 | farm11 | `164b182e-2888-4765-a56d-8a43fb017ab8` | world 0, cycle 15, 8926.8 | 1 | .bin/longrun/farm11.out、.bin/oni_helper/164b182e-2888-4765-a56d-8a43fb017ab8.jsonl |
| 2026-12-13T17:45:21.508Z | 阶段一 | mine8 | `4f3709f6-6fc5-4166-82d2-e9c2ad679bb9` | world 0, cycle 15, 8926.8 | 1 | .bin/longrun/mine8.out、.bin/oni_helper/4f3709f6-6fc5-4166-82d2-e9c2ad679bb9.jsonl |
| 2026-12-13T17:47:15.122Z | 阶段一 | cook1 | `27e26176-2261-4a68-895f-3b80b96fbc20` | world 0, cycle 16, 9204.0 | 1 | .bin/longrun/cook1.out、.bin/oni_helper/27e26176-2261-4a68-895f-3b80b96fbc20.jsonl |
| 2026-12-13T17:49:52.539Z | 阶段一 | airlow1 | `17a1e106-26ac-4715-b790-972f307343ea` | world 0, cycle 16, 9204.0 | 1 | .bin/longrun/airlow1.out、.bin/oni_helper/17a1e106-26ac-4715-b790-972f307343ea.jsonl |
| 2026-12-13T17:52:08.069Z | 阶段一 | airlow2 | `6990657b-0530-4781-9e66-a8862814a9c5` | world 0, cycle 16, 9499.9 | 1 | .bin/longrun/airlow2.out、.bin/oni_helper/6990657b-0530-4781-9e66-a8862814a9c5.jsonl |
| 2026-12-13T17:55:08.246Z | 阶段一 | washfix | `6e083953-aa4d-49bd-b798-f2df5b8d65d9` | world 0, cycle 17, 9667.9 | 1 | .bin/longrun/washfix.out、.bin/oni_helper/6e083953-aa4d-49bd-b798-f2df5b8d65d9.jsonl |
| 2026-12-13T17:56:45.462Z | 阶段一 | rescue1 | `1083c27e-7f3f-49e3-aa87-3fdb20bfa2d2` | world 0, cycle 17, 9789.3 | 1 | .bin/longrun/rescue1.out、.bin/oni_helper/1083c27e-7f3f-49e3-aa87-3fdb20bfa2d2.jsonl |
| 2026-12-13T17:59:28.136Z | 阶段一 | washfix2 | `3038ab6b-3a35-4f48-aedb-3ef11faee551` | world 0, cycle 17, 9902.8 | 1 | .bin/longrun/washfix2.out、.bin/oni_helper/3038ab6b-3a35-4f48-aedb-3ef11faee551.jsonl |
| 2026-12-13T17:59:58.985Z | 阶段一 | carb1 | `81d3644d-cc30-4ff7-9201-8bd5a71b01ec` | world 0, cycle 17, 9902.8 | 1 | .bin/longrun/carb1.out、.bin/oni_helper/81d3644d-cc30-4ff7-9201-8bd5a71b01ec.jsonl |
| 2026-12-13T18:02:33.889Z | 阶段一 | carb2 | `bce41004-6a6d-4c48-88d2-9c88f05b086e` | world 0, cycle 18, 10237.3 | 1 | .bin/longrun/carb2.out、.bin/oni_helper/bce41004-6a6d-4c48-88d2-9c88f05b086e.jsonl |
| 2026-12-13T18:04:52.569Z | 阶段一 | latrine1 | `b18bf233-3990-4825-aa9d-282aef0d4b6d` | world 0, cycle 18, 10581.7 | 1 | .bin/longrun/latrine1.out、.bin/oni_helper/b18bf233-3990-4825-aa9d-282aef0d4b6d.jsonl |
| 2026-12-13T18:05:07.654Z | 阶段一 | latrine2 | `31db2296-48da-4e6b-aa16-cc0f2f0cfde7` | world 0, cycle 18, 10581.7 | 1 | .bin/longrun/latrine2.out、.bin/oni_helper/31db2296-48da-4e6b-aa16-cc0f2f0cfde7.jsonl |
| 2026-12-13T18:05:47.636Z | 阶段一 | latrine3 | `5b7f4b69-8d9c-4d87-8129-b53348e3832d` | world 0, cycle 18, 10581.7 | 1 | .bin/longrun/latrine3.out、.bin/oni_helper/5b7f4b69-8d9c-4d87-8129-b53348e3832d.jsonl |
| 2026-12-13T18:09:27.329Z | 阶段一 | mop1 | `56fd7e75-45cb-4517-aab6-128f68591bf4` | world 0, cycle 18, 10757.4 | 1 | .bin/longrun/mop1.out、.bin/oni_helper/56fd7e75-45cb-4517-aab6-128f68591bf4.jsonl |
| 2026-12-13T18:10:42.829Z | 阶段一 | mop2 | `6944bc10-5cfa-433e-80d5-ad0703895124` | world 0, cycle 19, 10915.6 | 1 | .bin/longrun/mop2.out、.bin/oni_helper/6944bc10-5cfa-433e-80d5-ad0703895124.jsonl |
| 2026-12-13T18:12:15.226Z | 阶段一 | carb3 | `3e8cb2d5-478b-4c6f-a919-8a1ec295e98e` | world 0, cycle 19, 11050.0 | 1 | .bin/longrun/carb3.out、.bin/oni_helper/3e8cb2d5-478b-4c6f-a919-8a1ec295e98e.jsonl |
| 2026-12-13T18:12:33.176Z | 阶段一 | care1 | `8cd10a57-187d-4a7e-b380-57be7e2917f5` | world 0, cycle 19, 11050.0 | 1 | .bin/longrun/care1.out、.bin/oni_helper/8cd10a57-187d-4a7e-b380-57be7e2917f5.jsonl |
| 2026-12-13T18:14:28.013Z | 阶段一 | care2 | `782b0974-ad05-4ed2-a049-0f3b7dbf3187` | world 0, cycle 19, 11312.4 | 1 | .bin/longrun/care2.out、.bin/oni_helper/782b0974-ad05-4ed2-a049-0f3b7dbf3187.jsonl |
| 2026-12-13T18:14:56.015Z | 阶段一 | carb4 | `ae1a5a6f-0206-4916-b652-652fa59fc082` | world 0, cycle 19, 11312.4 | 1 | .bin/longrun/carb4.out、.bin/oni_helper/ae1a5a6f-0206-4916-b652-652fa59fc082.jsonl |
| 2026-12-13T18:15:14.400Z | 阶段一 | care3 | `0afea72a-96f9-4e40-a881-42dd3aab2e6b` | world 0, cycle 19, 11312.4 | 1 | .bin/longrun/care3.out、.bin/oni_helper/0afea72a-96f9-4e40-a881-42dd3aab2e6b.jsonl |
| 2026-12-13T18:16:37.374Z | 阶段一 | carb5 | `e3d6ecae-0352-4d06-b802-3c475b864199` | world 0, cycle 20, 11506.5 | 1 | .bin/longrun/carb5.out、.bin/oni_helper/e3d6ecae-0352-4d06-b802-3c475b864199.jsonl |
| 2026-12-13T18:19:09.483Z | 阶段一 | doorproof | `e4ab35fc-72c3-418d-a98f-fca1e580e83e` | world 0, cycle 20, 11883.9 | 1 | .bin/longrun/doorproof.out、.bin/oni_helper/e4ab35fc-72c3-418d-a98f-fca1e580e83e.jsonl |
| 2026-12-13T18:19:26.947Z | 阶段一 | carb6 | `48fb32a3-bc88-4d1a-882e-f389f3bae538` | world 0, cycle 20, 11883.9 | 1 | .bin/longrun/carb6.out、.bin/oni_helper/48fb32a3-bc88-4d1a-882e-f389f3bae538.jsonl |
| 2026-12-13T18:19:56.699Z | 阶段一 | carb7 | `c091e422-4697-407c-ad69-ad953c42d40c` | world 0, cycle 20, 11887.2 | 1 | .bin/longrun/carb7.out、.bin/oni_helper/c091e422-4697-407c-ad69-ad953c42d40c.jsonl |
| 2026-12-13T18:23:34.616Z | 阶段一 | clean1 | `071e5c3a-0f88-4b2f-8d10-d58d30ea3e5f` | world 0, cycle 21, 12129.2 | 1 | .bin/longrun/clean1.out、.bin/oni_helper/071e5c3a-0f88-4b2f-8d10-d58d30ea3e5f.jsonl |
| 2026-12-13T18:24:36.998Z | 阶段一 | clean2 | `33f6354d-c1f9-40fd-8c97-f1af3438c447` | world 0, cycle 21, 12205.9 | 1 | .bin/longrun/clean2.out、.bin/oni_helper/33f6354d-c1f9-40fd-8c97-f1af3438c447.jsonl |
| 2026-12-13T18:26:52.960Z | 阶段一 | clean3 | `48a63364-78a8-447f-8680-1cfccb2bb9b4` | world 0, cycle 21, 12358.1 | 1 | .bin/longrun/clean3.out、.bin/oni_helper/48a63364-78a8-447f-8680-1cfccb2bb9b4.jsonl |
| 2026-12-13T18:27:05.462Z | 阶段一 | copper21 | `81f2170c-17e5-4b6a-b0f6-da14ec641bdf` | world 0, cycle 21, 12358.1 | 1 | .bin/longrun/copper21.out、.bin/oni_helper/81f2170c-17e5-4b6a-b0f6-da14ec641bdf.jsonl |
| 2026-12-13T18:28:42.395Z | 阶段一 | step21 | `65452d68-0edf-4afc-918d-07212868cafc` | world 0, cycle 21, 12572.3 | 1 | .bin/longrun/step21.out、.bin/oni_helper/65452d68-0edf-4afc-918d-07212868cafc.jsonl |
| 2026-12-13T18:29:00.441Z | 阶段一 | step22 | `55bc7389-c8ee-4c04-bad8-f25d52b944ed` | world 0, cycle 21, 12572.3 | 1 | .bin/longrun/step22.out、.bin/oni_helper/55bc7389-c8ee-4c04-bad8-f25d52b944ed.jsonl |
| 2026-12-13T18:30:11.990Z | 阶段一 | step23 | `fd3ae34e-ae23-4560-9ec3-8cc759f2c772` | world 0, cycle 22, 12710.7 | 1 | .bin/longrun/step23.out、.bin/oni_helper/fd3ae34e-ae23-4560-9ec3-8cc759f2c772.jsonl |
| 2026-12-13T18:30:53.705Z | 阶段一 | deep21 | `98280ac0-6803-40b1-baea-4a4c2bd5d706` | world 0, cycle 22, 12710.7 | 1 | .bin/longrun/deep21.out、.bin/oni_helper/98280ac0-6803-40b1-baea-4a4c2bd5d706.jsonl |
| 2026-12-13T18:32:15.684Z | 阶段一 | gas4 | `61dfdced-9532-4991-9251-80d67c12b2ca` | world 0, cycle 22, 12867.4 | 1 | .bin/longrun/gas4.out、.bin/oni_helper/61dfdced-9532-4991-9251-80d67c12b2ca.jsonl |
| 2026-12-13T18:32:28.850Z | 阶段一 | gas4step | `147c318b-0830-4201-a573-76e9f76f0567` | world 0, cycle 22, 12867.4 | 1 | .bin/longrun/gas4step.out、.bin/oni_helper/147c318b-0830-4201-a573-76e9f76f0567.jsonl |
| 2026-12-13T18:34:24.165Z | 阶段一 | deepcheck | `ad16ad79-94b4-41cf-a280-47525597aabc` | world 0, cycle 22, 13124.4 | 1 | .bin/longrun/deepcheck.out、.bin/oni_helper/ad16ad79-94b4-41cf-a280-47525597aabc.jsonl |
| 2026-12-13T18:35:11.196Z | 阶段一 | meal22 | `5c8076da-edbe-4df6-b802-e4299eabf10d` | world 0, cycle 22, 13124.4 | 1 | .bin/longrun/meal22.out、.bin/oni_helper/5c8076da-edbe-4df6-b802-e4299eabf10d.jsonl |
| 2026-12-13T18:41:00.548Z | 阶段一 | deepverify | `df119e5a-5d48-4b82-afa1-cb2cc0860394` | world 0, cycle 23, 13295.4 | 1 | .bin/longrun/deepverify.out、.bin/oni_helper/df119e5a-5d48-4b82-afa1-cb2cc0860394.jsonl |
| 2026-12-13T18:42:48.728Z | 阶段一 | compost23 | `7afce1cd-15da-4e35-8ac4-f84d46c87ffe` | world 0, cycle 23, 13295.4 | 1 | .bin/longrun/compost23.out、.bin/oni_helper/7afce1cd-15da-4e35-8ac4-f84d46c87ffe.jsonl |
| 2026-12-13T18:43:36.660Z | 阶段一 | farm23 | `befe8b20-0111-4b79-8f2a-c65ce0f664d1` | world 0, cycle 23, 13295.4 | 1 | .bin/longrun/farm23.out、.bin/oni_helper/befe8b20-0111-4b79-8f2a-c65ce0f664d1.jsonl |
| 2026-12-13T18:45:17.789Z | 阶段一 | unplant23 | `1e61203d-4d7f-4e2b-9b23-20d6a4b27f50` | world 0, cycle 23, 13514.6 | 1 | .bin/longrun/unplant23.out、.bin/oni_helper/1e61203d-4d7f-4e2b-9b23-20d6a4b27f50.jsonl |
| 2026-12-13T18:45:36.054Z | 阶段一 | bottles23 | `70a89153-9f89-4d4a-80ce-fe7ff4f3264d` | world 0, cycle 23, 13514.6 | 1 | .bin/longrun/bottles23.out、.bin/oni_helper/70a89153-9f89-4d4a-80ce-fe7ff4f3264d.jsonl |
| 2026-12-13T18:47:06.932Z | 阶段一 | sow23 | `0e678313-0d89-4597-98cb-47403b764f37` | world 0, cycle 23, 13708.7 | 1 | .bin/longrun/sow23.out、.bin/oni_helper/0e678313-0d89-4597-98cb-47403b764f37.jsonl |
| 2026-12-13T18:47:25.652Z | 阶段一 | empty23 | `52d7ad2a-0c28-4b87-a984-c406ee94c6d6` | world 0, cycle 23, 13708.7 | 1 | .bin/longrun/empty23.out、.bin/oni_helper/52d7ad2a-0c28-4b87-a984-c406ee94c6d6.jsonl |
| 2026-12-13T18:57:49.195Z | 阶段一 | diet24 | `c8d4e0dd-458a-473f-9d6a-507d66ec2ff8` | world 0, cycle 24, 13816.7 | 1 | .bin/longrun/diet24.out、.bin/oni_helper/c8d4e0dd-458a-473f-9d6a-507d66ec2ff8.jsonl |
| 2026-12-13T18:59:16.695Z | 阶段一 | grill24 | `928d56b0-6d03-4ab2-afa0-e68afb14014f` | world 0, cycle 24, 13837.2 | 1 | .bin/longrun/grill24.out、.bin/oni_helper/928d56b0-6d03-4ab2-afa0-e68afb14014f.jsonl |
| 2026-12-13T19:01:06.842Z | 阶段一 | clean24 | `8f4c7fbb-080e-4fb5-915a-ea05e4ef7707` | world 0, cycle 24, 14012.3 | 1 | .bin/longrun/clean24.out、.bin/oni_helper/8f4c7fbb-080e-4fb5-915a-ea05e4ef7707.jsonl |
| 2026-12-13T19:01:27.175Z | 阶段一 | pit24 | `07c1c055-586a-4989-988f-e0bf9d01d2c9` | world 0, cycle 24, 14012.3 | 1 | .bin/longrun/pit24.out、.bin/oni_helper/07c1c055-586a-4989-988f-e0bf9d01d2c9.jsonl |
| 2026-12-13T19:03:39.591Z | 阶段一 | berry24 | `41cbf5d0-6895-4947-b501-47ffa6d75495` | world 0, cycle 24, 14272.9 | 1 | .bin/longrun/berry24.out、.bin/oni_helper/41cbf5d0-6895-4947-b501-47ffa6d75495.jsonl |
| 2026-12-13T19:06:10.537Z | 阶段一 | rock25 | `bfeb2ccf-d90a-4ca7-96bc-c1d570122c69` | world 0, cycle 25, 14628.8 | 1 | .bin/longrun/rock25.out、.bin/oni_helper/bfeb2ccf-d90a-4ca7-96bc-c1d570122c69.jsonl |
| 2026-12-13T19:06:58.102Z | 阶段一 | rock25b | `5a2f68ca-3a32-43fc-8dfa-e50966d21a9b` | world 0, cycle 25, 14628.8 | 1 | .bin/longrun/rock25b.out、.bin/oni_helper/5a2f68ca-3a32-43fc-8dfa-e50966d21a9b.jsonl |
| 2026-12-13T19:07:27.386Z | 阶段一 | support25 | `c5c3e172-d694-43e4-a5a7-6ac44a0e7404` | world 0, cycle 25, 14628.8 | 1 | .bin/longrun/support25.out、.bin/oni_helper/c5c3e172-d694-43e4-a5a7-6ac44a0e7404.jsonl |
| 2026-12-13T19:07:58.735Z | 阶段一 | sewage25 | `6b1bcdfe-a34c-4813-8e52-d038fc870237` | world 0, cycle 25, 14628.8 | 1 | .bin/longrun/sewage25.out、.bin/oni_helper/6b1bcdfe-a34c-4813-8e52-d038fc870237.jsonl |
| 2026-12-13T19:08:39.417Z | 阶段一 | shaft25 | `afcdfe4a-296c-40dd-bb57-181e0510a3f1` | world 0, cycle 25, 14628.8 | 1 | .bin/longrun/shaft25.out、.bin/oni_helper/afcdfe4a-296c-40dd-bb57-181e0510a3f1.jsonl |
| 2026-12-13T19:09:04.334Z | 阶段一 | pass25 | `80c0d0c7-d22d-42c0-9f0c-427f9d19d2d2` | world 0, cycle 25, 14628.8 | 1 | .bin/longrun/pass25.out、.bin/oni_helper/80c0d0c7-d22d-42c0-9f0c-427f9d19d2d2.jsonl |
| 2026-12-13T19:09:39.732Z | 阶段一 | support25b | `5aacb8a8-6317-4b84-b54e-07ac15d5f0a6` | world 0, cycle 25, 14628.8 | 1 | .bin/longrun/support25b.out、.bin/oni_helper/5aacb8a8-6317-4b84-b54e-07ac15d5f0a6.jsonl |
| 2026-12-13T19:09:55.966Z | 阶段一 | pass25b | `be13d14e-d757-4525-8d5d-1df7d7f47dc0` | world 0, cycle 25, 14628.8 | 1 | .bin/longrun/pass25b.out、.bin/oni_helper/be13d14e-d757-4525-8d5d-1df7d7f47dc0.jsonl |
| 2026-12-13T19:12:00.895Z | 阶段一 | reinforce25 | `e6b0e38b-7bcd-4778-bb38-d267355d10ea` | world 0, cycle 25, 14945.2 | 1 | .bin/longrun/reinforce25.out、.bin/oni_helper/e6b0e38b-7bcd-4778-bb38-d267355d10ea.jsonl |
| 2026-12-13T19:13:52.459Z | 阶段一 | pit26 | `5cd33ed2-35f0-4b9a-b50c-81d6d8ee3587` | world 0, cycle 26, 15210.4 | 1 | .bin/longrun/pit26.out、.bin/oni_helper/5cd33ed2-35f0-4b9a-b50c-81d6d8ee3587.jsonl |
| 2026-12-13T19:14:08.725Z | 阶段一 | fridge26 | `86ecfd27-5a57-400a-bbc7-52b115851ea6` | world 0, cycle 26, 15210.4 | 1 | .bin/longrun/fridge26.out、.bin/oni_helper/86ecfd27-5a57-400a-bbc7-52b115851ea6.jsonl |
| 2026-12-13T19:15:18.341Z | 阶段一 | cold26 | `2e4141d6-73d7-4a8e-a68b-c4318dfea676` | world 0, cycle 26, 15355.8 | 1 | .bin/longrun/cold26.out、.bin/oni_helper/2e4141d6-73d7-4a8e-a68b-c4318dfea676.jsonl |
| 2026-12-13T19:16:34.052Z | 阶段一 | drain26 | `b511cf5d-e216-4d09-9f5c-382c8abb2cde` | world 0, cycle 26, 15527.4 | 1 | .bin/longrun/drain26.out、.bin/oni_helper/b511cf5d-e216-4d09-9f5c-382c8abb2cde.jsonl |
| 2026-12-13T19:16:55.403Z | 阶段一 | air26 | `e81affea-1f76-4354-8e31-a7e3b9d70e06` | world 0, cycle 26, 15527.4 | 1 | .bin/longrun/air26.out、.bin/oni_helper/e81affea-1f76-4354-8e31-a7e3b9d70e06.jsonl |
| 2026-12-13T19:17:18.868Z | 阶段一 | retire26 | `b2bc5fb8-88c7-4888-8edd-cdfc5a5e0f71` | world 0, cycle 26, 15527.4 | 1 | .bin/longrun/retire26.out、.bin/oni_helper/b2bc5fb8-88c7-4888-8edd-cdfc5a5e0f71.jsonl |
| 2026-12-13T19:19:09.730Z | 阶段一 | air27 | `04f4a32b-ed31-4c3a-8dd0-2e4171f02535` | world 0, cycle 27, 15802.5 | 1 | .bin/longrun/air27.out、.bin/oni_helper/04f4a32b-ed31-4c3a-8dd0-2e4171f02535.jsonl |
| 2026-12-13T19:20:34.879Z | 阶段一 | bread27 | `f5785c4f-b134-48cb-8195-fef9f87a3b37` | world 0, cycle 27, 15978.4 | 1 | .bin/longrun/bread27.out、.bin/oni_helper/f5785c4f-b134-48cb-8195-fef9f87a3b37.jsonl |
| 2026-12-13T19:21:00.659Z | 阶段一 | lining27 | `06d9b73c-5984-45ad-9542-a0901e44d989` | world 0, cycle 27, 15978.4 | 1 | .bin/longrun/lining27.out、.bin/oni_helper/06d9b73c-5984-45ad-9542-a0901e44d989.jsonl |
| 2026-12-13T19:23:20.716Z | 阶段一 | release28 | `be2b3c54-84a3-4d36-acce-e7c570043360` | world 0, cycle 28, 16309.3 | 1 | .bin/longrun/release28.out、.bin/oni_helper/be2b3c54-84a3-4d36-acce-e7c570043360.jsonl |
| 2026-12-13T19:25:24.974Z | 阶段一 | cleanEat28 | `a9c7dd7a-4239-4c83-9a06-e189effc7f21` | world 0, cycle 28, 16480.0 | 1 | .bin/longrun/cleanEat28.out、.bin/oni_helper/a9c7dd7a-4239-4c83-9a06-e189effc7f21.jsonl |
| 2026-12-13T19:26:16.710Z | 阶段一 | divert28 | `1a8a9247-4317-41d7-8c48-4cfb684f2d0a` | world 0, cycle 28, 16480.3 | 1 | .bin/longrun/divert28.out、.bin/oni_helper/1a8a9247-4317-41d7-8c48-4cfb684f2d0a.jsonl |
| 2026-12-13T19:26:32.961Z | 阶段一 | discard28 | `87250d15-ba10-438d-920a-03b9d82e4912` | world 0, cycle 28, 16480.3 | 1 | .bin/longrun/discard28.out、.bin/oni_helper/87250d15-ba10-438d-920a-03b9d82e4912.jsonl |
| 2026-12-13T19:27:32.980Z | 阶段一 | resume28 | `c20829bf-11a7-4cea-8426-602c6d3db9e4` | world 0, cycle 28, 16492.5 | 1 | .bin/longrun/resume28.out、.bin/oni_helper/c20829bf-11a7-4cea-8426-602c6d3db9e4.jsonl |
| 2026-12-13T19:28:12.365Z | 阶段一 | hygiene28 | `b47f4805-8efe-49b3-8404-b548a4756bee` | world 0, cycle 28, 16492.5 | 1 | .bin/longrun/hygiene28.out、.bin/oni_helper/b47f4805-8efe-49b3-8404-b548a4756bee.jsonl |
| 2026-12-13T19:28:46.582Z | 阶段一 | raise28 | `f6637147-d2f8-4ffe-89fe-cea1cedb5bbb` | world 0, cycle 28, 16492.5 | 1 | .bin/longrun/raise28.out、.bin/oni_helper/f6637147-d2f8-4ffe-89fe-cea1cedb5bbb.jsonl |
| 2026-12-13T19:29:51.734Z | 阶段一 | switch28 | `8f6643ea-9c0e-4747-9cca-f30f2f8850d0` | world 0, cycle 28, 16633.3 | 1 | .bin/longrun/switch28.out、.bin/oni_helper/8f6643ea-9c0e-4747-9cca-f30f2f8850d0.jsonl |
| 2026-12-13T19:30:25.403Z | 阶段一 | wash28 | `8be137cd-140f-4827-aa75-0fcdde5feb2f` | world 0, cycle 28, 16659.2 | 1 | .bin/longrun/wash28.out、.bin/oni_helper/8be137cd-140f-4827-aa75-0fcdde5feb2f.jsonl |
| 2026-12-13T19:33:50.757Z | 阶段一 | store29 | `e612a8db-9951-40d6-9c76-6460ef320b54` | world 0, cycle 29, 16977.1 | 1 | .bin/longrun/store29.out、.bin/oni_helper/e612a8db-9951-40d6-9c76-6460ef320b54.jsonl |
| 2026-12-13T19:38:13.506Z | 阶段一 | store30 | `a59008a5-270a-45e3-ba19-aac948870fcb` | world 0, cycle 30, 17598.1 | 1 | .bin/longrun/store30.out、.bin/oni_helper/a59008a5-270a-45e3-ba19-aac948870fcb.jsonl |
| 2026-12-13T19:38:31.874Z | 阶段一 | ore30 | `1f5ba77b-b5ba-4839-b6f0-6f8a9e5d7cff` | world 0, cycle 30, 17598.1 | 1 | .bin/longrun/ore30.out、.bin/oni_helper/1f5ba77b-b5ba-4839-b6f0-6f8a9e5d7cff.jsonl |
| 2026-12-13T19:42:34.936Z | 阶段一 | card31 | `8fcfaf57-4550-4546-8b3a-a5ab73ad308a` | world 0, cycle 31, 18248.6 | 1 | .bin/longrun/card31.out、.bin/oni_helper/8fcfaf57-4550-4546-8b3a-a5ab73ad308a.jsonl |
| 2026-12-13T19:42:49.119Z | 阶段一 | ore31 | `cd0ed9c3-54d2-402d-9bba-a1a5077ba1a5` | world 0, cycle 31, 18248.6 | 1 | .bin/longrun/ore31.out、.bin/oni_helper/cd0ed9c3-54d2-402d-9bba-a1a5077ba1a5.jsonl |
| 2026-12-13T19:46:54.333Z | 阶段一 | air32 | `a11aab03-d23d-4f10-a81c-9a77bbc50ffb` | world 0, cycle 32, 18934.2 | 1 | .bin/longrun/air32.out、.bin/oni_helper/a11aab03-d23d-4f10-a81c-9a77bbc50ffb.jsonl |
| 2026-12-13T19:47:24.865Z | 阶段一 | air32b | `72c6df33-9897-4d27-806e-da27b617c343` | world 0, cycle 32, 18934.2 | 1 | .bin/longrun/air32b.out、.bin/oni_helper/72c6df33-9897-4d27-806e-da27b617c343.jsonl |
| 2026-12-13T19:48:09.031Z | 阶段一 | air32c | `c830cf4d-af9c-4a8a-94fe-9ed47cd454f5` | world 0, cycle 32, 18934.2 | 1 | .bin/longrun/air32c.out、.bin/oni_helper/c830cf4d-af9c-4a8a-94fe-9ed47cd454f5.jsonl |
| 2026-12-13T19:48:48.413Z | 阶段一 | sk32 | `148e9131-5142-4b93-87b6-3d52f3f4c749` | world 0, cycle 32, 18978.8 | 1 | .bin/longrun/sk32.out、.bin/oni_helper/148e9131-5142-4b93-87b6-3d52f3f4c749.jsonl |
| 2026-12-13T19:50:17.143Z | 阶段一 | link32 | `3b236e13-eb11-450a-bb84-aca65406287b` | world 0, cycle 32, 19155.2 | 1 | .bin/longrun/link32.out、.bin/oni_helper/3b236e13-eb11-450a-bb84-aca65406287b.jsonl |
| 2026-12-13T19:51:11.034Z | 阶段一 | pipe32 | `86620267-b372-44a1-b17a-4dfe03c6c7b0` | world 0, cycle 32, 19160.6 | 1 | .bin/longrun/pipe32.out、.bin/oni_helper/86620267-b372-44a1-b17a-4dfe03c6c7b0.jsonl |
| 2026-12-13T19:53:01.423Z | 阶段一 | clean33 | `fac74626-7052-498e-ab93-7ef7d3ffdf6b` | world 0, cycle 33, 19341.1 | 1 | .bin/longrun/clean33.out、.bin/oni_helper/fac74626-7052-498e-ab93-7ef7d3ffdf6b.jsonl |
| 2026-12-13T19:54:23.420Z | 阶段一 | link33 | `8806585c-524d-4c47-adc4-9b0d565e5d80` | world 0, cycle 33, 19503.9 | 1 | .bin/longrun/link33.out、.bin/oni_helper/8806585c-524d-4c47-adc4-9b0d565e5d80.jsonl |
| 2026-12-13T19:54:57.626Z | 阶段一 | fill33 | `fccbba92-5745-4136-a14c-ee01c8ba1a1d` | world 0, cycle 33, 19537.3 | 1 | .bin/longrun/fill33.out、.bin/oni_helper/fccbba92-5745-4136-a14c-ee01c8ba1a1d.jsonl |
| 2026-12-13T19:55:21.708Z | 阶段一 | fill33b | `69674fbe-98ca-46d4-923f-ec1e3f907e2e` | world 0, cycle 33, 19537.3 | 1 | .bin/longrun/fill33b.out、.bin/oni_helper/69674fbe-98ca-46d4-923f-ec1e3f907e2e.jsonl |
| 2026-12-13T19:56:04.186Z | 阶段一 | off33 | `3f23a8c1-307d-408f-b237-6ba147ac7fad` | world 0, cycle 33, 19542.6 | 1 | .bin/longrun/off33.out、.bin/oni_helper/3f23a8c1-307d-408f-b237-6ba147ac7fad.jsonl |
| 2026-12-13T19:56:44.638Z | 阶段一 | balance33 | `f44d02f9-8a24-4aff-b38c-319955b86c0c` | world 0, cycle 33, 19618.1 | 1 | .bin/longrun/balance33.out、.bin/oni_helper/f44d02f9-8a24-4aff-b38c-319955b86c0c.jsonl |
| 2026-12-13T19:57:43.125Z | 阶段一 | bridge33 | `c2702e00-6237-426d-b1af-b8896b32ad20` | world 0, cycle 33, 19723.5 | 1 | .bin/longrun/bridge33.out、.bin/oni_helper/c2702e00-6237-426d-b1af-b8896b32ad20.jsonl |
| 2026-12-13T19:58:43.245Z | 阶段一 | prime34 | `5e5db64e-0573-4ad7-b2e8-a41d24956842` | world 0, cycle 34, 19838.9 | 1 | .bin/longrun/prime34.out、.bin/oni_helper/5e5db64e-0573-4ad7-b2e8-a41d24956842.jsonl |
| 2026-12-13T19:59:24.164Z | 阶段一 | close34 | `8f04d3f3-5ecb-4936-90b4-85039970efe9` | world 0, cycle 34, 19858.1 | 1 | .bin/longrun/close34.out、.bin/oni_helper/8f04d3f3-5ecb-4936-90b4-85039970efe9.jsonl |
| 2026-12-13T20:03:34.474Z | 阶段一 | review35 | `b391ef88-bc46-421c-a7b1-a377dd0072df` | world 0, cycle 35, 20529.0 | 1 | .bin/longrun/review35.out、.bin/oni_helper/b391ef88-bc46-421c-a7b1-a377dd0072df.jsonl |
| 2026-12-13T20:03:42.657Z | 阶段一 | unbridge35 | `38b70100-3294-447c-8e1f-e191b9703e60` | world 0, cycle 35, 20529.0 | 1 | .bin/longrun/unbridge35.out、.bin/oni_helper/38b70100-3294-447c-8e1f-e191b9703e60.jsonl |
| 2026-12-13T20:04:33.926Z | 阶段一 | air35 | `d2ab8dd7-7670-408b-9044-cefce04ff9ca` | world 0, cycle 35, 20635.1 | 1 | .bin/longrun/air35.out、.bin/oni_helper/d2ab8dd7-7670-408b-9044-cefce04ff9ca.jsonl |
| 2026-12-13T20:08:38.480Z | 阶段一 | verify36 | `161992ec-af55-4921-b269-ca9889ef554c` | world 0, cycle 36, 21271.2 | 1 | .bin/longrun/verify36.out、.bin/oni_helper/161992ec-af55-4921-b269-ca9889ef554c.jsonl |
| 2026-12-13T20:13:27.498Z | 阶段一 | vent37 | `9bca4d4e-fb93-4787-b6e7-bfab853c469a` | world 0, cycle 37, 21896.5 | 1 | .bin/longrun/vent37.out、.bin/oni_helper/9bca4d4e-fb93-4787-b6e7-bfab853c469a.jsonl |
| 2026-12-13T20:13:55.814Z | 阶段一 | center37 | `aaff1ecc-9bb6-452d-b692-7f0a494d3adb` | world 0, cycle 37, 21896.5 | 1 | .bin/longrun/center37.out、.bin/oni_helper/aaff1ecc-9bb6-452d-b692-7f0a494d3adb.jsonl |
| 2026-12-13T20:15:19.115Z | 阶段一 | feedback37 | `b8cee90c-67b7-48a4-afea-a56fe253e21b` | world 0, cycle 37, 22064.7 | 1 | .bin/longrun/feedback37.out、.bin/oni_helper/b8cee90c-67b7-48a4-afea-a56fe253e21b.jsonl |
| 2026-12-13T20:15:30.065Z | 阶段一 | connect37 | `23fb91d1-060d-4076-a020-97efd81d312b` | world 0, cycle 37, 22064.7 | 1 | .bin/longrun/connect37.out、.bin/oni_helper/23fb91d1-060d-4076-a020-97efd81d312b.jsonl |
| 2026-12-13T20:22:57.005Z | 阶段一 | press168 | `7b949c61-51d5-4d93-9567-08eaf622b048` | world 0, cycle 38, 22716.5 | 1 | .bin/longrun/press168.out、.bin/oni_helper/7b949c61-51d5-4d93-9567-08eaf622b048.jsonl |
| 2026-12-13T20:26:50.999Z | 阶段一 | o6decision | `aab9fb05-811f-4c5e-8aff-fbd0aae10caf` | world 0, cycle 39, 23326.7 | 1 | .bin/longrun/o6decision.out、.bin/oni_helper/aab9fb05-811f-4c5e-8aff-fbd0aae10caf.jsonl |
| 2026-12-13T20:28:05.434Z | 阶段二 | solidstart | `78ec5760-cb25-468c-814c-5ea11a2fde68` | world 0, cycle 39, 23326.7 | 1 | .bin/longrun/solidstart.out、.bin/oni_helper/78ec5760-cb25-468c-814c-5ea11a2fde68.jsonl |
| 2026-12-13T20:36:11.121Z | 阶段二 | solidverified | `7cf5371b-2744-4265-89e7-d61b09196199` | world 0, cycle 41, 24416.7 | 1 | .bin/longrun/solidverified.out、.bin/oni_helper/7cf5371b-2744-4265-89e7-d61b09196199.jsonl |
| 2026-12-13T20:41:55.813Z | 阶段二 | solidefficient | `f240652b-b083-4292-929f-8f1deae8773d` | world 0, cycle 42, 25046.2 | 1 | .bin/longrun/solidefficient.out、.bin/oni_helper/f240652b-b083-4292-929f-8f1deae8773d.jsonl |
| 2026-12-13T20:44:01.296Z | 阶段二 | twoclose | `e19d7a81-1078-442b-9cc5-d823d97b73b3` | world 0, cycle 42, 25058.9 | 1 | .bin/longrun/twoclose.out、.bin/oni_helper/e19d7a81-1078-442b-9cc5-d823d97b73b3.jsonl |
| 2026-12-13T20:47:54.224Z | 阶段二 | review_fix | `046dce18-a7d6-4192-9849-a94d163e8f43` | world 0, cycle 42, 25058.9 | 未知 | .bin/longrun/review_fix.out、.bin/oni_helper/046dce18-a7d6-4192-9849-a94d163e8f43.jsonl |

## 游戏助手模型用量（assistant）

表中列出订阅模型的用量记录，calls 为实际调用次数。游戏推进由另一张表单独汇总。

| TASK UUID | 来源行 | input | cached | output | calls | elapsedMs | 游戏秒 |
|---|---|---:|---:|---:|---:|---:|---:|
| `d353d5d4-a088-440e-b378-895135c760c7` | d353d5d4-a088-440e-b378-895135c760c7:d353d5d4-a088-440e-b378-895135c760c7.jsonl:2 | 7194 | 0 | 144 | 1 | 7700 | 未知 |
| `d353d5d4-a088-440e-b378-895135c760c7` | d353d5d4-a088-440e-b378-895135c760c7:d353d5d4-a088-440e-b378-895135c760c7.jsonl:4 | 7327 | 4224 | 159 | 1 | 5329 | 未知 |
| `d353d5d4-a088-440e-b378-895135c760c7` | d353d5d4-a088-440e-b378-895135c760c7:d353d5d4-a088-440e-b378-895135c760c7.jsonl:6 | 7361 | 4224 | 151 | 1 | 4985 | 未知 |
| `d353d5d4-a088-440e-b378-895135c760c7` | d353d5d4-a088-440e-b378-895135c760c7:d353d5d4-a088-440e-b378-895135c760c7.jsonl:8 | 7313 | 4224 | 184 | 1 | 5942 | 未知 |
| `d353d5d4-a088-440e-b378-895135c760c7` | d353d5d4-a088-440e-b378-895135c760c7:d353d5d4-a088-440e-b378-895135c760c7.jsonl:10 | 7360 | 0 | 177 | 1 | 5788 | 未知 |
| `d353d5d4-a088-440e-b378-895135c760c7` | d353d5d4-a088-440e-b378-895135c760c7:d353d5d4-a088-440e-b378-895135c760c7.jsonl:12 | 7356 | 4224 | 242 | 1 | 6745 | 未知 |
| `dafd0808-ba67-47c6-8279-42895f21348a` | dafd0808-ba67-47c6-8279-42895f21348a:dafd0808-ba67-47c6-8279-42895f21348a.jsonl:15 | 33106 | 10752 | 869 | 3 | 27990 | 0.0 |
| `e7bc77ae-976b-4c6b-ab92-b1a658e506e8` | e7bc77ae-976b-4c6b-ab92-b1a658e506e8:e7bc77ae-976b-4c6b-ab92-b1a658e506e8.jsonl:19 | 41383 | 20480 | 267 | 4 | 15559 | 0.0 |
| `b201e99e-bdf1-4592-8e42-ea749cd2eb3e` | b201e99e-bdf1-4592-8e42-ea749cd2eb3e:b201e99e-bdf1-4592-8e42-ea749cd2eb3e.jsonl:17 | 8427 | 4224 | 184 | 1 | 6673 | 0.0 |
| `dfb0110b-b1c4-4ccb-aa16-28d81e94ad1a` | dfb0110b-b1c4-4ccb-aa16-28d81e94ad1a:dfb0110b-b1c4-4ccb-aa16-28d81e94ad1a.jsonl:19 | 9365 | 6528 | 453 | 1 | 11706 | 0.0 |
| `f379cfb6-893f-4720-9e7a-e3c6a02e47f0` | f379cfb6-893f-4720-9e7a-e3c6a02e47f0:f379cfb6-893f-4720-9e7a-e3c6a02e47f0.jsonl:31 | 23468 | 8448 | 316 | 2 | 11974 | 0.0 |
| `cf18e7eb-124c-4357-97c0-90465da7e291` | cf18e7eb-124c-4357-97c0-90465da7e291:cf18e7eb-124c-4357-97c0-90465da7e291.jsonl:24 | 23871 | 10752 | 246 | 2 | 11491 | 0.0 |
| `2e0e02b4-60ed-4e04-8db4-02279e0db922` | 2e0e02b4-60ed-4e04-8db4-02279e0db922:2e0e02b4-60ed-4e04-8db4-02279e0db922.jsonl:22 | 21799 | 13056 | 213 | 2 | 10592 | 0.0 |
| `f9e0263f-c60d-4275-8256-e32dca3fcce5` | f9e0263f-c60d-4275-8256-e32dca3fcce5:f9e0263f-c60d-4275-8256-e32dca3fcce5.jsonl:24 | 19613 | 6528 | 259 | 2 | 10874 | 0.0 |
| `fc43b103-03d4-43ad-8583-513142e1c58f` | fc43b103-03d4-43ad-8583-513142e1c58f:fc43b103-03d4-43ad-8583-513142e1c58f.jsonl:22 | 22743 | 10752 | 269 | 2 | 12591 | 0.0 |
| `134b336a-4bab-4eb4-acc0-cd13a21c196c` | 134b336a-4bab-4eb4-acc0-cd13a21c196c:134b336a-4bab-4eb4-acc0-cd13a21c196c.jsonl:25 | 8969 | 4224 | 638 | 1 | 15225 | 0.0 |
| `d312f1f3-a34b-43bb-8512-68b14b6fcc2a` | d312f1f3-a34b-43bb-8512-68b14b6fcc2a:d312f1f3-a34b-43bb-8512-68b14b6fcc2a.jsonl:20 | 9151 | 4224 | 153 | 1 | 6795 | 0.0 |
| `ddcbd689-92b7-49de-8d71-b34f205d6caa` | ddcbd689-92b7-49de-8d71-b34f205d6caa:ddcbd689-92b7-49de-8d71-b34f205d6caa.jsonl:19 | 9665 | 4224 | 228 | 1 | 7262 | 0.0 |
| `7767b3fb-1f28-48c3-acf5-6b83c0b20e33` | 7767b3fb-1f28-48c3-acf5-6b83c0b20e33:7767b3fb-1f28-48c3-acf5-6b83c0b20e33.jsonl:24 | 21804 | 10496 | 275 | 2 | 10507 | 0.0 |
| `2a78808a-bb13-4aeb-8db5-228a522f9e34` | 2a78808a-bb13-4aeb-8db5-228a522f9e34:2a78808a-bb13-4aeb-8db5-228a522f9e34.jsonl:17 | 9346 | 4224 | 138 | 1 | 5374 | 0.0 |
| `93c18e2e-ac2f-4cf4-bc02-c98cb51d7e83` | 93c18e2e-ac2f-4cf4-bc02-c98cb51d7e83:93c18e2e-ac2f-4cf4-bc02-c98cb51d7e83.jsonl:32 | 26058 | 10496 | 316 | 2 | 14490 | 0.0 |
| `a13d971f-72fb-44fd-b8a5-3744f67201b0` | a13d971f-72fb-44fd-b8a5-3744f67201b0:a13d971f-72fb-44fd-b8a5-3744f67201b0.jsonl:22 | 9569 | 6272 | 641 | 1 | 14407 | 0.0 |
| `570f2be9-3482-42dc-b142-98de3f6d1bac` | 570f2be9-3482-42dc-b142-98de3f6d1bac:570f2be9-3482-42dc-b142-98de3f6d1bac.jsonl:17 | 9200 | 6272 | 98 | 1 | 6225 | 0.0 |
| `d321910f-8f7b-4b0d-9444-25cb0343c335` | d321910f-8f7b-4b0d-9444-25cb0343c335:d321910f-8f7b-4b0d-9444-25cb0343c335.jsonl:27 | 9988 | 4224 | 202 | 1 | 7824 | 0.0 |
| `3bba9b2c-a363-43a4-b47d-19ae5d5d04cd` | 3bba9b2c-a363-43a4-b47d-19ae5d5d04cd:3bba9b2c-a363-43a4-b47d-19ae5d5d04cd.jsonl:17 | 9867 | 4224 | 77 | 1 | 4625 | 0.0 |
| `4b29c25c-edd3-42b9-b276-9a1cb7ad86ec` | 4b29c25c-edd3-42b9-b276-9a1cb7ad86ec:4b29c25c-edd3-42b9-b276-9a1cb7ad86ec.jsonl:19 | 10176 | 4224 | 210 | 1 | 7208 | 0.0 |
| `ea85ca46-9927-4a53-96d5-3e0f74bc4077` | ea85ca46-9927-4a53-96d5-3e0f74bc4077:ea85ca46-9927-4a53-96d5-3e0f74bc4077.jsonl:27 | 23662 | 10624 | 437 | 2 | 14957 | 0.0 |
| `3448e12a-0a28-4c79-8298-45ae45014402` | 3448e12a-0a28-4c79-8298-45ae45014402:3448e12a-0a28-4c79-8298-45ae45014402.jsonl:24 | 24145 | 10624 | 244 | 2 | 10339 | 0.0 |
| `207d3f0c-fa07-4d6d-9863-2038d42aebf4` | 207d3f0c-fa07-4d6d-9863-2038d42aebf4:207d3f0c-fa07-4d6d-9863-2038d42aebf4.jsonl:21 | 10264 | 4224 | 257 | 1 | 8023 | 0.0 |
| `db5668b7-49c4-437b-8a83-0f1064406f56` | db5668b7-49c4-437b-8a83-0f1064406f56:db5668b7-49c4-437b-8a83-0f1064406f56.jsonl:20 | 9988 | 6400 | 156 | 1 | 6498 | 0.0 |
| `51a25116-95b4-4add-9f43-aac399e4c57c` | 51a25116-95b4-4add-9f43-aac399e4c57c:51a25116-95b4-4add-9f43-aac399e4c57c.jsonl:19 | 10451 | 6400 | 370 | 1 | 10139 | 0.0 |
| `90c5c0ab-0f8d-47e8-a048-2152d6e0225d` | 90c5c0ab-0f8d-47e8-a048-2152d6e0225d:90c5c0ab-0f8d-47e8-a048-2152d6e0225d.jsonl:17 | 11166 | 6400 | 123 | 1 | 5123 | 0.0 |
| `9f71bd6c-3ed0-4d45-b429-e6dcd2a68b31` | 9f71bd6c-3ed0-4d45-b429-e6dcd2a68b31:9f71bd6c-3ed0-4d45-b429-e6dcd2a68b31.jsonl:24 | 27066 | 10624 | 267 | 2 | 11090 | 0.0 |
| `708e5c0d-ce49-4df7-8fd7-831b7d0e5190` | 708e5c0d-ce49-4df7-8fd7-831b7d0e5190:708e5c0d-ce49-4df7-8fd7-831b7d0e5190.jsonl:24 | 29470 | 8448 | 424 | 2 | 13756 | 0.0 |
| `17dc904d-4dd8-451c-a87a-1b4d8d98c1d5` | 17dc904d-4dd8-451c-a87a-1b4d8d98c1d5:17dc904d-4dd8-451c-a87a-1b4d8d98c1d5.jsonl:25 | 27632 | 8448 | 301 | 2 | 11322 | 0.0 |
| `4908c5f3-ce48-48fe-8ce8-8db826ddb5b8` | 4908c5f3-ce48-48fe-8ce8-8db826ddb5b8:4908c5f3-ce48-48fe-8ce8-8db826ddb5b8.jsonl:19 | 11289 | 6400 | 368 | 1 | 9756 | 0.0 |
| `78c4ca91-0e65-4801-943c-cc1760965916` | 78c4ca91-0e65-4801-943c-cc1760965916:78c4ca91-0e65-4801-943c-cc1760965916.jsonl:19 | 10207 | 4224 | 96 | 1 | 5140 | 0.0 |
| `ee035ffb-965c-452f-9c63-9f02c8b6a9b3` | ee035ffb-965c-452f-9c63-9f02c8b6a9b3:ee035ffb-965c-452f-9c63-9f02c8b6a9b3.jsonl:25 | 24322 | 10752 | 446 | 2 | 14539 | 0.0 |
| `01dcd500-4901-4faf-9afa-3f3bcf7cb1e3` | 01dcd500-4901-4faf-9afa-3f3bcf7cb1e3:01dcd500-4901-4faf-9afa-3f3bcf7cb1e3.jsonl:31 | 9965 | 0 | 118 | 1 | 5690 | 0.0 |
| `4cc9893d-6733-48c4-93a7-45af3724b7d8` | 4cc9893d-6733-48c4-93a7-45af3724b7d8:4cc9893d-6733-48c4-93a7-45af3724b7d8.jsonl:17 | 10511 | 4224 | 94 | 1 | 4629 | 0.0 |
| `d5757fd0-7322-47e1-96bd-77ac5120e28d` | d5757fd0-7322-47e1-96bd-77ac5120e28d:d5757fd0-7322-47e1-96bd-77ac5120e28d.jsonl:24 | 21854 | 8448 | 243 | 2 | 10023 | 0.0 |
| `dd82165f-cf10-4396-bfe6-679a24de729b` | dd82165f-cf10-4396-bfe6-679a24de729b:dd82165f-cf10-4396-bfe6-679a24de729b.jsonl:25 | 39232 | 10752 | 552 | 2 | 15624 | 0.0 |
| `c7313291-1a5f-4d37-adcd-9ecbc1f3f749` | c7313291-1a5f-4d37-adcd-9ecbc1f3f749:c7313291-1a5f-4d37-adcd-9ecbc1f3f749.jsonl:49 | 10576 | 6528 | 114 | 1 | 6207 | 0.0 |
| `fcacb38b-3072-4fd7-a7d8-b849cc2fae00` | fcacb38b-3072-4fd7-a7d8-b849cc2fae00:fcacb38b-3072-4fd7-a7d8-b849cc2fae00.jsonl:17 | 16035 | 6528 | 131 | 1 | 5406 | 0.0 |
| `38957ce1-601c-4696-a05c-28d3e4cf7ff8` | 38957ce1-601c-4696-a05c-28d3e4cf7ff8:38957ce1-601c-4696-a05c-28d3e4cf7ff8.jsonl:25 | 23588 | 13056 | 242 | 2 | 10990 | 0.0 |
| `3ef9689a-3c9f-49a4-896a-973d06586718` | 3ef9689a-3c9f-49a4-896a-973d06586718:3ef9689a-3c9f-49a4-896a-973d06586718.jsonl:17 | 9480 | 6528 | 78 | 1 | 4457 | 0.0 |
| `4154468b-33de-4c3b-b408-08019909a7d8` | 4154468b-33de-4c3b-b408-08019909a7d8:4154468b-33de-4c3b-b408-08019909a7d8.jsonl:28 | 20939 | 13056 | 398 | 2 | 13374 | 0.0 |
| `77e5cc64-49a1-4f76-a7dc-f884b38f87d4` | 77e5cc64-49a1-4f76-a7dc-f884b38f87d4:77e5cc64-49a1-4f76-a7dc-f884b38f87d4.jsonl:22 | 22778 | 8448 | 368 | 2 | 12408 | 0.0 |
| `a2b52e07-019e-400e-b86b-92b3055bde08` | a2b52e07-019e-400e-b86b-92b3055bde08:a2b52e07-019e-400e-b86b-92b3055bde08.jsonl:20 | 10096 | 6656 | 69 | 1 | 4241 | 0.0 |
| `863d8795-cd45-44f3-b66e-7e014ed2c0a8` | 863d8795-cd45-44f3-b66e-7e014ed2c0a8:863d8795-cd45-44f3-b66e-7e014ed2c0a8.jsonl:19 | 10361 | 4224 | 134 | 1 | 5541 | 0.0 |
| `83627ad0-326f-4b8a-a046-f4769cabf2f6` | 83627ad0-326f-4b8a-a046-f4769cabf2f6:83627ad0-326f-4b8a-a046-f4769cabf2f6.jsonl:34 | 22198 | 10880 | 277 | 2 | 11578 | 0.0 |
| `c7163b1c-617b-4e7c-8450-8d722e8e49f4` | c7163b1c-617b-4e7c-8450-8d722e8e49f4:c7163b1c-617b-4e7c-8450-8d722e8e49f4.jsonl:52 | 41181 | 19968 | 702 | 3 | 23428 | 0.0 |
| `64b1ea3c-3755-4fd5-9942-d463a2327b18` | 64b1ea3c-3755-4fd5-9942-d463a2327b18:64b1ea3c-3755-4fd5-9942-d463a2327b18.jsonl:22 | 23144 | 10880 | 173 | 2 | 9542 | 0.0 |
| `d5699b1f-c5c9-4eaa-a06c-cc3e3ba7ba8d` | d5699b1f-c5c9-4eaa-a06c-cc3e3ba7ba8d:d5699b1f-c5c9-4eaa-a06c-cc3e3ba7ba8d.jsonl:40 | 10463 | 6656 | 272 | 1 | 8740 | 0.0 |
| `ca4f247f-13ca-4768-9141-661bc6a8b4c4` | ca4f247f-13ca-4768-9141-661bc6a8b4c4:ca4f247f-13ca-4768-9141-661bc6a8b4c4.jsonl:42 | 10560 | 6656 | 112 | 1 | 6491 | 0.0 |
| `e0987b01-41fc-4766-8381-03e43d65ad87` | e0987b01-41fc-4766-8381-03e43d65ad87:e0987b01-41fc-4766-8381-03e43d65ad87.jsonl:36 | 10660 | 6656 | 121 | 1 | 5990 | 0.0 |
| `d51052c7-0a83-40e7-856b-0db6d90225cc` | d51052c7-0a83-40e7-856b-0db6d90225cc:d51052c7-0a83-40e7-856b-0db6d90225cc.jsonl:19 | 10616 | 6656 | 159 | 1 | 6274 | 0.0 |
| `0c903d25-cb24-48e3-a3bf-3614e1991f96` | 0c903d25-cb24-48e3-a3bf-3614e1991f96:0c903d25-cb24-48e3-a3bf-3614e1991f96.jsonl:17 | 10698 | 6656 | 98 | 1 | 5392 | 0.0 |
| `915ece3f-005f-414a-b991-ef6dbfa2cd60` | 915ece3f-005f-414a-b991-ef6dbfa2cd60:915ece3f-005f-414a-b991-ef6dbfa2cd60.jsonl:24 | 12795 | 6656 | 291 | 1 | 8158 | 0.0 |
| `bf76f74a-09f9-4bbb-8511-bb34d7ae500c` | bf76f74a-09f9-4bbb-8511-bb34d7ae500c:bf76f74a-09f9-4bbb-8511-bb34d7ae500c.jsonl:20 | 10854 | 6656 | 123 | 1 | 6124 | 0.0 |
| `fe7791a9-e13f-4e48-940a-cd4f8222cd14` | fe7791a9-e13f-4e48-940a-cd4f8222cd14:fe7791a9-e13f-4e48-940a-cd4f8222cd14.jsonl:24 | 27920 | 13312 | 344 | 2 | 11923 | 0.0 |
| `ff8a5722-ddc7-49a6-889d-aab59cbb560e` | ff8a5722-ddc7-49a6-889d-aab59cbb560e:ff8a5722-ddc7-49a6-889d-aab59cbb560e.jsonl:36 | 22980 | 13312 | 260 | 2 | 11224 | 0.0 |
| `cf89ddd6-2b07-4a4d-887f-cfafd8c1d03a` | cf89ddd6-2b07-4a4d-887f-cfafd8c1d03a:cf89ddd6-2b07-4a4d-887f-cfafd8c1d03a.jsonl:17 | 11858 | 6656 | 145 | 1 | 5740 | 0.0 |
| `ee8271c1-343a-47bd-923c-1bd3c283dbb8` | ee8271c1-343a-47bd-923c-1bd3c283dbb8:ee8271c1-343a-47bd-923c-1bd3c283dbb8.jsonl:31 | 10016 | 6656 | 91 | 1 | 5007 | 0.0 |
| `616b0489-709f-4ff4-b79e-12d527bfb9bb` | 616b0489-709f-4ff4-b79e-12d527bfb9bb:616b0489-709f-4ff4-b79e-12d527bfb9bb.jsonl:29 | 11131 | 4224 | 183 | 1 | 6974 | 0.0 |
| `6fef0ee8-ec60-4814-a992-1bc1cd655fe4` | 6fef0ee8-ec60-4814-a992-1bc1cd655fe4:6fef0ee8-ec60-4814-a992-1bc1cd655fe4.jsonl:19 | 10358 | 4224 | 81 | 1 | 4972 | 0.0 |
| `b9309f88-2890-450a-a8ce-27cba99dbf58` | b9309f88-2890-450a-a8ce-27cba99dbf58:b9309f88-2890-450a-a8ce-27cba99dbf58.jsonl:27 | 10142 | 6656 | 144 | 1 | 6106 | 0.0 |
| `7e80f6b0-209f-4fb6-a207-03822ec715cb` | 7e80f6b0-209f-4fb6-a207-03822ec715cb:7e80f6b0-209f-4fb6-a207-03822ec715cb.jsonl:22 | 22054 | 10880 | 181 | 2 | 9318 | 0.0 |
| `d06646c1-3308-4745-9ef9-2bdd5c54c197` | d06646c1-3308-4745-9ef9-2bdd5c54c197:d06646c1-3308-4745-9ef9-2bdd5c54c197.jsonl:17 | 12078 | 4224 | 129 | 1 | 5507 | 0.0 |
| `35ab61e5-77d4-4d14-95ed-59d59e21dd39` | 35ab61e5-77d4-4d14-95ed-59d59e21dd39:35ab61e5-77d4-4d14-95ed-59d59e21dd39.jsonl:30 | 41626 | 17536 | 749 | 3 | 23155 | 0.0 |
| `f8e47f80-9a5c-4e55-a945-0dcb2f7b5b24` | f8e47f80-9a5c-4e55-a945-0dcb2f7b5b24:f8e47f80-9a5c-4e55-a945-0dcb2f7b5b24.jsonl:21 | 12890 | 6656 | 140 | 1 | 5524 | 0.0 |
| `4913274c-00b8-450d-b190-12c53145966f` | 4913274c-00b8-450d-b190-12c53145966f:4913274c-00b8-450d-b190-12c53145966f.jsonl:25 | 28856 | 13312 | 345 | 2 | 12242 | 0.0 |
| `60abead2-6674-4265-b9d8-d949e406e073` | 60abead2-6674-4265-b9d8-d949e406e073:60abead2-6674-4265-b9d8-d949e406e073.jsonl:18 | 11369 | 6656 | 819 | 1 | 17623 | 0.0 |
| `47ef4382-50e1-41df-aa9d-ce4db1859b9e` | 47ef4382-50e1-41df-aa9d-ce4db1859b9e:47ef4382-50e1-41df-aa9d-ce4db1859b9e.jsonl:23 | 10431 | 4224 | 163 | 1 | 6491 | 0.0 |
| `20bb073d-aaa2-4caf-a5ed-74b8d3884da4` | 20bb073d-aaa2-4caf-a5ed-74b8d3884da4:20bb073d-aaa2-4caf-a5ed-74b8d3884da4.jsonl:28 | 9722 | 4224 | 91 | 1 | 4874 | 0.0 |
| `aa444f8e-1b23-4760-8df2-d7ecb5715ae1` | aa444f8e-1b23-4760-8df2-d7ecb5715ae1:aa444f8e-1b23-4760-8df2-d7ecb5715ae1.jsonl:20 | 13179 | 4224 | 84 | 1 | 4524 | 0.0 |
| `66b8e170-73fe-4a02-97ed-bf24a4e5a293` | 66b8e170-73fe-4a02-97ed-bf24a4e5a293:66b8e170-73fe-4a02-97ed-bf24a4e5a293.jsonl:30 | 39026 | 17792 | 404 | 3 | 16391 | 0.0 |
| `164b182e-2888-4765-a56d-8a43fb017ab8` | 164b182e-2888-4765-a56d-8a43fb017ab8:164b182e-2888-4765-a56d-8a43fb017ab8.jsonl:34 | 37921 | 17792 | 528 | 3 | 18174 | 0.0 |
| `4f3709f6-6fc5-4166-82d2-e9c2ad679bb9` | 4f3709f6-6fc5-4166-82d2-e9c2ad679bb9:4f3709f6-6fc5-4166-82d2-e9c2ad679bb9.jsonl:29 | 27933 | 13568 | 208 | 2 | 9375 | 0.0 |
| `27e26176-2261-4a68-895f-3b80b96fbc20` | 27e26176-2261-4a68-895f-3b80b96fbc20:27e26176-2261-4a68-895f-3b80b96fbc20.jsonl:18 | 11383 | 6784 | 113 | 1 | 5607 | 0.0 |
| `17a1e106-26ac-4715-b790-972f307343ea` | 17a1e106-26ac-4715-b790-972f307343ea:17a1e106-26ac-4715-b790-972f307343ea.jsonl:39 | 29063 | 11008 | 387 | 2 | 12957 | 0.0 |
| `6990657b-0530-4781-9e66-a8862814a9c5` | 6990657b-0530-4781-9e66-a8862814a9c5:6990657b-0530-4781-9e66-a8862814a9c5.jsonl:31 | 13287 | 6784 | 159 | 1 | 6173 | 0.0 |
| `6e083953-aa4d-49bd-b798-f2df5b8d65d9` | 6e083953-aa4d-49bd-b798-f2df5b8d65d9:6e083953-aa4d-49bd-b798-f2df5b8d65d9.jsonl:19 | 10651 | 6784 | 483 | 1 | 11840 | 0.0 |
| `1083c27e-7f3f-49e3-aa87-3fdb20bfa2d2` | 1083c27e-7f3f-49e3-aa87-3fdb20bfa2d2:1083c27e-7f3f-49e3-aa87-3fdb20bfa2d2.jsonl:17 | 9853 | 6784 | 195 | 1 | 6974 | 0.0 |
| `3038ab6b-3a35-4f48-aedb-3ef11faee551` | 3038ab6b-3a35-4f48-aedb-3ef11faee551:3038ab6b-3a35-4f48-aedb-3ef11faee551.jsonl:28 | 25202 | 13568 | 347 | 2 | 11640 | 0.0 |
| `81d3644d-cc30-4ff7-9201-8bd5a71b01ec` | 81d3644d-cc30-4ff7-9201-8bd5a71b01ec:81d3644d-cc30-4ff7-9201-8bd5a71b01ec.jsonl:25 | 24210 | 11008 | 365 | 2 | 12640 | 0.0 |
| `bce41004-6a6d-4c48-88d2-9c88f05b086e` | bce41004-6a6d-4c48-88d2-9c88f05b086e:bce41004-6a6d-4c48-88d2-9c88f05b086e.jsonl:37 | 25560 | 13568 | 413 | 2 | 13542 | 0.0 |
| `b18bf233-3990-4825-aa9d-282aef0d4b6d` | b18bf233-3990-4825-aa9d-282aef0d4b6d:b18bf233-3990-4825-aa9d-282aef0d4b6d.jsonl:25 | 11385 | 4224 | 199 | 1 | 6775 | 0.0 |
| `31db2296-48da-4e6b-aa16-cc0f2f0cfde7` | 31db2296-48da-4e6b-aa16-cc0f2f0cfde7:31db2296-48da-4e6b-aa16-cc0f2f0cfde7.jsonl:15 | 10096 | 4224 | 82 | 1 | 4342 | 0.0 |
| `5b7f4b69-8d9c-4d87-8129-b53348e3832d` | 5b7f4b69-8d9c-4d87-8129-b53348e3832d:5b7f4b69-8d9c-4d87-8129-b53348e3832d.jsonl:26 | 20538 | 13568 | 447 | 2 | 13591 | 0.0 |
| `56fd7e75-45cb-4517-aab6-128f68591bf4` | 56fd7e75-45cb-4517-aab6-128f68591bf4:56fd7e75-45cb-4517-aab6-128f68591bf4.jsonl:27 | 11915 | 4224 | 120 | 1 | 5224 | 0.0 |
| `6944bc10-5cfa-433e-80d5-ad0703895124` | 6944bc10-5cfa-433e-80d5-ad0703895124:6944bc10-5cfa-433e-80d5-ad0703895124.jsonl:21 | 12175 | 4224 | 124 | 1 | 5275 | 0.0 |
| `3e8cb2d5-478b-4c6f-a919-8a1ec295e98e` | 3e8cb2d5-478b-4c6f-a919-8a1ec295e98e:3e8cb2d5-478b-4c6f-a919-8a1ec295e98e.jsonl:25 | 24137 | 11008 | 219 | 2 | 9124 | 0.0 |
| `8cd10a57-187d-4a7e-b380-57be7e2917f5` | 8cd10a57-187d-4a7e-b380-57be7e2917f5:8cd10a57-187d-4a7e-b380-57be7e2917f5.jsonl:26 | 11495 | 6784 | 199 | 1 | 6858 | 0.0 |
| `782b0974-ad05-4ed2-a049-0f3b7dbf3187` | 782b0974-ad05-4ed2-a049-0f3b7dbf3187:782b0974-ad05-4ed2-a049-0f3b7dbf3187.jsonl:24 | 12483 | 4224 | 198 | 1 | 6823 | 0.0 |
| `ae1a5a6f-0206-4916-b652-652fa59fc082` | ae1a5a6f-0206-4916-b652-652fa59fc082:ae1a5a6f-0206-4916-b652-652fa59fc082.jsonl:21 | 24054 | 8448 | 439 | 2 | 13423 | 0.0 |
| `0afea72a-96f9-4e40-a881-42dd3aab2e6b` | 0afea72a-96f9-4e40-a881-42dd3aab2e6b:0afea72a-96f9-4e40-a881-42dd3aab2e6b.jsonl:19 | 10557 | 4224 | 146 | 1 | 5772 | 0.0 |
| `e3d6ecae-0352-4d06-b802-3c475b864199` | e3d6ecae-0352-4d06-b802-3c475b864199:e3d6ecae-0352-4d06-b802-3c475b864199.jsonl:33 | 11963 | 6784 | 193 | 1 | 6890 | 0.0 |
| `e4ab35fc-72c3-418d-a98f-fca1e580e83e` | e4ab35fc-72c3-418d-a98f-fca1e580e83e:e4ab35fc-72c3-418d-a98f-fca1e580e83e.jsonl:18 | 10171 | 4224 | 262 | 1 | 7525 | 0.0 |
| `48fb32a3-bc88-4d1a-882e-f389f3bae538` | 48fb32a3-bc88-4d1a-882e-f389f3bae538:48fb32a3-bc88-4d1a-882e-f389f3bae538.jsonl:30 | 11911 | 6784 | 213 | 1 | 7090 | 0.0 |
| `c091e422-4697-407c-ad69-ad953c42d40c` | c091e422-4697-407c-ad69-ad953c42d40c:c091e422-4697-407c-ad69-ad953c42d40c.jsonl:19 | 12104 | 6784 | 161 | 1 | 6073 | 0.0 |
| `071e5c3a-0f88-4b2f-8d10-d58d30ea3e5f` | 071e5c3a-0f88-4b2f-8d10-d58d30ea3e5f:071e5c3a-0f88-4b2f-8d10-d58d30ea3e5f.jsonl:20 | 11958 | 0 | 90 | 1 | 4924 | 0.0 |
| `33f6354d-c1f9-40fd-8c97-f1af3438c447` | 33f6354d-c1f9-40fd-8c97-f1af3438c447:33f6354d-c1f9-40fd-8c97-f1af3438c447.jsonl:20 | 11399 | 6784 | 73 | 1 | 4441 | 0.0 |
| `48a63364-78a8-447f-8680-1cfccb2bb9b4` | 48a63364-78a8-447f-8680-1cfccb2bb9b4:48a63364-78a8-447f-8680-1cfccb2bb9b4.jsonl:22 | 12574 | 4224 | 182 | 1 | 6292 | 0.0 |
| `81f2170c-17e5-4b6a-b0f6-da14ec641bdf` | 81f2170c-17e5-4b6a-b0f6-da14ec641bdf:81f2170c-17e5-4b6a-b0f6-da14ec641bdf.jsonl:20 | 12869 | 6912 | 175 | 1 | 6107 | 0.0 |
| `65452d68-0edf-4afc-918d-07212868cafc` | 65452d68-0edf-4afc-918d-07212868cafc:65452d68-0edf-4afc-918d-07212868cafc.jsonl:20 | 13008 | 4224 | 113 | 1 | 5090 | 0.0 |
| `55bc7389-c8ee-4c04-bad8-f25d52b944ed` | 55bc7389-c8ee-4c04-bad8-f25d52b944ed:55bc7389-c8ee-4c04-bad8-f25d52b944ed.jsonl:20 | 10980 | 6912 | 84 | 1 | 4643 | 0.0 |
| `fd3ae34e-ae23-4560-9ec3-8cc759f2c772` | fd3ae34e-ae23-4560-9ec3-8cc759f2c772:fd3ae34e-ae23-4560-9ec3-8cc759f2c772.jsonl:14 | 12649 | 6912 | 63 | 1 | 4174 | 0.0 |
| `98280ac0-6803-40b1-baea-4a4c2bd5d706` | 98280ac0-6803-40b1-baea-4a4c2bd5d706:98280ac0-6803-40b1-baea-4a4c2bd5d706.jsonl:20 | 11030 | 6912 | 134 | 1 | 6822 | 0.0 |
| `61dfdced-9532-4991-9251-80d67c12b2ca` | 61dfdced-9532-4991-9251-80d67c12b2ca:61dfdced-9532-4991-9251-80d67c12b2ca.jsonl:26 | 13020 | 4224 | 155 | 1 | 5707 | 0.0 |
| `147c318b-0830-4201-a573-76e9f76f0567` | 147c318b-0830-4201-a573-76e9f76f0567:147c318b-0830-4201-a573-76e9f76f0567.jsonl:20 | 11196 | 4224 | 88 | 1 | 4906 | 0.0 |
| `ad16ad79-94b4-41cf-a280-47525597aabc` | ad16ad79-94b4-41cf-a280-47525597aabc:ad16ad79-94b4-41cf-a280-47525597aabc.jsonl:22 | 11215 | 4224 | 228 | 1 | 7007 | 0.0 |
| `5c8076da-edbe-4df6-b802-e4299eabf10d` | 5c8076da-edbe-4df6-b802-e4299eabf10d:5c8076da-edbe-4df6-b802-e4299eabf10d.jsonl:18 | 13739 | 6912 | 161 | 1 | 5657 | 0.0 |
| `df119e5a-5d48-4b82-afa1-cb2cc0860394` | df119e5a-5d48-4b82-afa1-cb2cc0860394:df119e5a-5d48-4b82-afa1-cb2cc0860394.jsonl:18 | 10612 | 10496 | 174 | 1 | 9523 | 0.0 |
| `7afce1cd-15da-4e35-8ac4-f84d46c87ffe` | 7afce1cd-15da-4e35-8ac4-f84d46c87ffe:7afce1cd-15da-4e35-8ac4-f84d46c87ffe.jsonl:17 | 12548 | 4224 | 142 | 1 | 5702 | 0.0 |
| `befe8b20-0111-4b79-8f2a-c65ce0f664d1` | befe8b20-0111-4b79-8f2a-c65ce0f664d1:befe8b20-0111-4b79-8f2a-c65ce0f664d1.jsonl:23 | 12972 | 7040 | 167 | 1 | 6457 | 0.0 |
| `1e61203d-4d7f-4e2b-9b23-20d6a4b27f50` | 1e61203d-4d7f-4e2b-9b23-20d6a4b27f50:1e61203d-4d7f-4e2b-9b23-20d6a4b27f50.jsonl:20 | 12787 | 4224 | 154 | 1 | 5807 | 0.0 |
| `70a89153-9f89-4d4a-80ce-fe7ff4f3264d` | 70a89153-9f89-4d4a-80ce-fe7ff4f3264d:70a89153-9f89-4d4a-80ce-fe7ff4f3264d.jsonl:24 | 12497 | 7040 | 159 | 1 | 5790 | 0.0 |
| `0e678313-0d89-4597-98cb-47403b764f37` | 0e678313-0d89-4597-98cb-47403b764f37:0e678313-0d89-4597-98cb-47403b764f37.jsonl:20 | 11756 | 4224 | 175 | 1 | 5924 | 0.0 |
| `52d7ad2a-0c28-4b87-a984-c406ee94c6d6` | 52d7ad2a-0c28-4b87-a984-c406ee94c6d6:52d7ad2a-0c28-4b87-a984-c406ee94c6d6.jsonl:18 | 13154 | 4224 | 120 | 1 | 5308 | 0.0 |
| `c8d4e0dd-458a-473f-9d6a-507d66ec2ff8` | c8d4e0dd-458a-473f-9d6a-507d66ec2ff8:c8d4e0dd-458a-473f-9d6a-507d66ec2ff8.jsonl:17 | 13055 | 4224 | 204 | 1 | 6657 | 0.0 |
| `928d56b0-6d03-4ab2-afa0-e68afb14014f` | 928d56b0-6d03-4ab2-afa0-e68afb14014f:928d56b0-6d03-4ab2-afa0-e68afb14014f.jsonl:20 | 13752 | 7168 | 216 | 1 | 6731 | 0.0 |
| `8f4c7fbb-080e-4fb5-915a-ea05e4ef7707` | 8f4c7fbb-080e-4fb5-915a-ea05e4ef7707:8f4c7fbb-080e-4fb5-915a-ea05e4ef7707.jsonl:18 | 14843 | 7168 | 203 | 1 | 6590 | 0.0 |
| `07c1c055-586a-4989-988f-e0bf9d01d2c9` | 07c1c055-586a-4989-988f-e0bf9d01d2c9:07c1c055-586a-4989-988f-e0bf9d01d2c9.jsonl:19 | 14559 | 7168 | 118 | 1 | 4874 | 0.0 |
| `41cbf5d0-6895-4947-b501-47ffa6d75495` | 41cbf5d0-6895-4947-b501-47ffa6d75495:41cbf5d0-6895-4947-b501-47ffa6d75495.jsonl:21 | 14910 | 4224 | 287 | 1 | 8673 | 0.0 |
| `bfeb2ccf-d90a-4ca7-96bc-c1d570122c69` | bfeb2ccf-d90a-4ca7-96bc-c1d570122c69:bfeb2ccf-d90a-4ca7-96bc-c1d570122c69.jsonl:28 | 43730 | 15616 | 403 | 3 | 16472 | 0.0 |
| `5a2f68ca-3a32-43fc-8dfa-e50966d21a9b` | 5a2f68ca-3a32-43fc-8dfa-e50966d21a9b:5a2f68ca-3a32-43fc-8dfa-e50966d21a9b.jsonl:24 | 11652 | 4224 | 111 | 1 | 5673 | 0.0 |
| `c5c3e172-d694-43e4-a5a7-6ac44a0e7404` | c5c3e172-d694-43e4-a5a7-6ac44a0e7404:c5c3e172-d694-43e4-a5a7-6ac44a0e7404.jsonl:18 | 10823 | 7168 | 236 | 1 | 7622 | 0.0 |
| `6b1bcdfe-a34c-4813-8e52-d038fc870237` | 6b1bcdfe-a34c-4813-8e52-d038fc870237:6b1bcdfe-a34c-4813-8e52-d038fc870237.jsonl:19 | 14421 | 4224 | 82 | 1 | 4424 | 0.0 |
| `afcdfe4a-296c-40dd-bb57-181e0510a3f1` | afcdfe4a-296c-40dd-bb57-181e0510a3f1:afcdfe4a-296c-40dd-bb57-181e0510a3f1.jsonl:15 | 13136 | 7168 | 97 | 1 | 4373 | 0.0 |
| `80c0d0c7-d22d-42c0-9f0c-427f9d19d2d2` | 80c0d0c7-d22d-42c0-9f0c-427f9d19d2d2:80c0d0c7-d22d-42c0-9f0c-427f9d19d2d2.jsonl:15 | 11747 | 4224 | 108 | 1 | 5190 | 0.0 |
| `5aacb8a8-6317-4b84-b54e-07ac15d5f0a6` | 5aacb8a8-6317-4b84-b54e-07ac15d5f0a6:5aacb8a8-6317-4b84-b54e-07ac15d5f0a6.jsonl:17 | 10500 | 7168 | 184 | 1 | 6291 | 0.0 |
| `be13d14e-d757-4525-8d5d-1df7d7f47dc0` | be13d14e-d757-4525-8d5d-1df7d7f47dc0:be13d14e-d757-4525-8d5d-1df7d7f47dc0.jsonl:21 | 12725 | 7168 | 89 | 1 | 4758 | 0.0 |
| `e6b0e38b-7bcd-4778-bb38-d267355d10ea` | e6b0e38b-7bcd-4778-bb38-d267355d10ea:e6b0e38b-7bcd-4778-bb38-d267355d10ea.jsonl:24 | 16394 | 4224 | 215 | 1 | 6973 | 0.0 |
| `5cd33ed2-35f0-4b9a-b50c-81d6d8ee3587` | 5cd33ed2-35f0-4b9a-b50c-81d6d8ee3587:5cd33ed2-35f0-4b9a-b50c-81d6d8ee3587.jsonl:24 | 12064 | 4224 | 96 | 1 | 4806 | 0.0 |
| `86ecfd27-5a57-400a-bbc7-52b115851ea6` | 86ecfd27-5a57-400a-bbc7-52b115851ea6:86ecfd27-5a57-400a-bbc7-52b115851ea6.jsonl:21 | 14261 | 4224 | 215 | 1 | 6924 | 0.0 |
| `2e4141d6-73d7-4a8e-a68b-c4318dfea676` | 2e4141d6-73d7-4a8e-a68b-c4318dfea676:2e4141d6-73d7-4a8e-a68b-c4318dfea676.jsonl:25 | 13098 | 4224 | 138 | 1 | 5624 | 0.0 |
| `b511cf5d-e216-4d09-9f5c-382c8abb2cde` | b511cf5d-e216-4d09-9f5c-382c8abb2cde:b511cf5d-e216-4d09-9f5c-382c8abb2cde.jsonl:24 | 13184 | 4224 | 179 | 1 | 6640 | 0.0 |
| `e81affea-1f76-4354-8e31-a7e3b9d70e06` | e81affea-1f76-4354-8e31-a7e3b9d70e06:e81affea-1f76-4354-8e31-a7e3b9d70e06.jsonl:15 | 11235 | 4224 | 110 | 1 | 4657 | 0.0 |
| `b2bc5fb8-88c7-4888-8edd-cdfc5a5e0f71` | b2bc5fb8-88c7-4888-8edd-cdfc5a5e0f71:b2bc5fb8-88c7-4888-8edd-cdfc5a5e0f71.jsonl:22 | 11243 | 7168 | 103 | 1 | 5224 | 0.0 |
| `04f4a32b-ed31-4c3a-8dd0-2e4171f02535` | 04f4a32b-ed31-4c3a-8dd0-2e4171f02535:04f4a32b-ed31-4c3a-8dd0-2e4171f02535.jsonl:20 | 10909 | 4224 | 114 | 1 | 5190 | 0.0 |
| `f5785c4f-b134-48cb-8195-fef9f87a3b37` | f5785c4f-b134-48cb-8195-fef9f87a3b37:f5785c4f-b134-48cb-8195-fef9f87a3b37.jsonl:18 | 17203 | 7168 | 275 | 1 | 8423 | 0.0 |
| `06d9b73c-5984-45ad-9542-a0901e44d989` | 06d9b73c-5984-45ad-9542-a0901e44d989:06d9b73c-5984-45ad-9542-a0901e44d989.jsonl:23 | 11360 | 4224 | 187 | 1 | 6324 | 0.0 |
| `be2b3c54-84a3-4d36-acce-e7c570043360` | be2b3c54-84a3-4d36-acce-e7c570043360:be2b3c54-84a3-4d36-acce-e7c570043360.jsonl:18 | 11788 | 4224 | 186 | 1 | 5923 | 0.0 |
| `a9c7dd7a-4239-4c83-9a06-e189effc7f21` | a9c7dd7a-4239-4c83-9a06-e189effc7f21:a9c7dd7a-4239-4c83-9a06-e189effc7f21.jsonl:18 | 12996 | 7168 | 120 | 1 | 4924 | 0.0 |
| `1a8a9247-4317-41d7-8c48-4cfb684f2d0a` | 1a8a9247-4317-41d7-8c48-4cfb684f2d0a:1a8a9247-4317-41d7-8c48-4cfb684f2d0a.jsonl:19 | 11761 | 7168 | 92 | 1 | 4807 | 0.0 |
| `87250d15-ba10-438d-920a-03b9d82e4912` | 87250d15-ba10-438d-920a-03b9d82e4912:87250d15-ba10-438d-920a-03b9d82e4912.jsonl:19 | 12831 | 4224 | 134 | 1 | 5657 | 0.0 |
| `c20829bf-11a7-4cea-8426-602c6d3db9e4` | c20829bf-11a7-4cea-8426-602c6d3db9e4:c20829bf-11a7-4cea-8426-602c6d3db9e4.jsonl:23 | 13424 | 7168 | 320 | 1 | 8696 | 0.0 |
| `b47f4805-8efe-49b3-8404-b548a4756bee` | b47f4805-8efe-49b3-8404-b548a4756bee:b47f4805-8efe-49b3-8404-b548a4756bee.jsonl:15 | 14425 | 7168 | 68 | 1 | 3973 | 0.0 |
| `f6637147-d2f8-4ffe-89fe-cea1cedb5bbb` | f6637147-d2f8-4ffe-89fe-cea1cedb5bbb:f6637147-d2f8-4ffe-89fe-cea1cedb5bbb.jsonl:20 | 12029 | 4224 | 234 | 1 | 7256 | 0.0 |
| `8f6643ea-9c0e-4747-9cca-f30f2f8850d0` | 8f6643ea-9c0e-4747-9cca-f30f2f8850d0:8f6643ea-9c0e-4747-9cca-f30f2f8850d0.jsonl:19 | 11740 | 7168 | 122 | 1 | 5390 | 0.0 |
| `8be137cd-140f-4827-aa75-0fcdde5feb2f` | 8be137cd-140f-4827-aa75-0fcdde5feb2f:8be137cd-140f-4827-aa75-0fcdde5feb2f.jsonl:24 | 12190 | 7168 | 258 | 1 | 7641 | 0.0 |
| `e612a8db-9951-40d6-9c76-6460ef320b54` | e612a8db-9951-40d6-9c76-6460ef320b54:e612a8db-9951-40d6-9c76-6460ef320b54.jsonl:19 | 14085 | 7168 | 220 | 1 | 7241 | 0.0 |
| `a59008a5-270a-45e3-ba19-aac948870fcb` | a59008a5-270a-45e3-ba19-aac948870fcb:a59008a5-270a-45e3-ba19-aac948870fcb.jsonl:23 | 12190 | 4224 | 107 | 1 | 5057 | 0.0 |
| `1f5ba77b-b5ba-4839-b6f0-6f8a9e5d7cff` | 1f5ba77b-b5ba-4839-b6f0-6f8a9e5d7cff:1f5ba77b-b5ba-4839-b6f0-6f8a9e5d7cff.jsonl:20 | 15185 | 4224 | 93 | 1 | 4872 | 0.0 |
| `8fcfaf57-4550-4546-8b3a-a5ab73ad308a` | 8fcfaf57-4550-4546-8b3a-a5ab73ad308a:8fcfaf57-4550-4546-8b3a-a5ab73ad308a.jsonl:19 | 10495 | 4224 | 148 | 1 | 5341 | 0.0 |
| `cd0ed9c3-54d2-402d-9bba-a1a5077ba1a5` | cd0ed9c3-54d2-402d-9bba-a1a5077ba1a5:cd0ed9c3-54d2-402d-9bba-a1a5077ba1a5.jsonl:20 | 16250 | 4224 | 176 | 1 | 6090 | 0.0 |
| `a11aab03-d23d-4f10-a81c-9a77bbc50ffb` | a11aab03-d23d-4f10-a81c-9a77bbc50ffb:a11aab03-d23d-4f10-a81c-9a77bbc50ffb.jsonl:15 | 14555 | 7168 | 123 | 1 | 5057 | 0.0 |
| `72c6df33-9897-4d27-806e-da27b617c343` | 72c6df33-9897-4d27-806e-da27b617c343:72c6df33-9897-4d27-806e-da27b617c343.jsonl:15 | 14352 | 7168 | 83 | 1 | 4474 | 0.0 |
| `c830cf4d-af9c-4a8a-94fe-9ed47cd454f5` | c830cf4d-af9c-4a8a-94fe-9ed47cd454f5:c830cf4d-af9c-4a8a-94fe-9ed47cd454f5.jsonl:21 | 13035 | 7168 | 115 | 1 | 5230 | 0.0 |
| `148e9131-5142-4b93-87b6-3d52f3f4c749` | 148e9131-5142-4b93-87b6-3d52f3f4c749:148e9131-5142-4b93-87b6-3d52f3f4c749.jsonl:24 | 13798 | 4224 | 206 | 1 | 6940 | 0.0 |
| `3b236e13-eb11-450a-bb84-aca65406287b` | 3b236e13-eb11-450a-bb84-aca65406287b:3b236e13-eb11-450a-bb84-aca65406287b.jsonl:20 | 15060 | 4224 | 217 | 1 | 6874 | 0.0 |
| `86620267-b372-44a1-b17a-4dfe03c6c7b0` | 86620267-b372-44a1-b17a-4dfe03c6c7b0:86620267-b372-44a1-b17a-4dfe03c6c7b0.jsonl:32 | 15130 | 4224 | 566 | 1 | 14174 | 0.0 |
| `fac74626-7052-498e-ab93-7ef7d3ffdf6b` | fac74626-7052-498e-ab93-7ef7d3ffdf6b:fac74626-7052-498e-ab93-7ef7d3ffdf6b.jsonl:38 | 15351 | 4224 | 314 | 1 | 9540 | 0.0 |
| `8806585c-524d-4c47-adc4-9b0d565e5d80` | 8806585c-524d-4c47-adc4-9b0d565e5d80:8806585c-524d-4c47-adc4-9b0d565e5d80.jsonl:20 | 15714 | 4224 | 319 | 1 | 9708 | 0.0 |
| `fccbba92-5745-4136-a14c-ee01c8ba1a1d` | fccbba92-5745-4136-a14c-ee01c8ba1a1d:fccbba92-5745-4136-a14c-ee01c8ba1a1d.jsonl:14 | 14442 | 7296 | 153 | 1 | 5656 | 0.0 |
| `69674fbe-98ca-46d4-923f-ec1e3f907e2e` | 69674fbe-98ca-46d4-923f-ec1e3f907e2e:69674fbe-98ca-46d4-923f-ec1e3f907e2e.jsonl:18 | 19834 | 7296 | 103 | 1 | 4690 | 0.0 |
| `3f23a8c1-307d-408f-b237-6ba147ac7fad` | 3f23a8c1-307d-408f-b237-6ba147ac7fad:3f23a8c1-307d-408f-b237-6ba147ac7fad.jsonl:18 | 13889 | 7296 | 117 | 1 | 4774 | 0.0 |
| `f44d02f9-8a24-4aff-b38c-319955b86c0c` | f44d02f9-8a24-4aff-b38c-319955b86c0c:f44d02f9-8a24-4aff-b38c-319955b86c0c.jsonl:18 | 15872 | 4224 | 128 | 1 | 5157 | 0.0 |
| `c2702e00-6237-426d-b1af-b8896b32ad20` | c2702e00-6237-426d-b1af-b8896b32ad20:c2702e00-6237-426d-b1af-b8896b32ad20.jsonl:20 | 17627 | 7296 | 335 | 1 | 9140 | 0.0 |
| `5e5db64e-0573-4ad7-b2e8-a41d24956842` | 5e5db64e-0573-4ad7-b2e8-a41d24956842:5e5db64e-0573-4ad7-b2e8-a41d24956842.jsonl:18 | 16144 | 7296 | 169 | 1 | 8301 | 0.0 |
| `8f04d3f3-5ecb-4936-90b4-85039970efe9` | 8f04d3f3-5ecb-4936-90b4-85039970efe9:8f04d3f3-5ecb-4936-90b4-85039970efe9.jsonl:18 | 16039 | 7296 | 186 | 1 | 6339 | 0.0 |
| `b391ef88-bc46-421c-a7b1-a377dd0072df` | b391ef88-bc46-421c-a7b1-a377dd0072df:b391ef88-bc46-421c-a7b1-a377dd0072df.jsonl:18 | 12750 | 7296 | 284 | 1 | 7947 | 0.0 |
| `38b70100-3294-447c-8e1f-e191b9703e60` | 38b70100-3294-447c-8e1f-e191b9703e60:38b70100-3294-447c-8e1f-e191b9703e60.jsonl:19 | 16905 | 7296 | 119 | 1 | 5008 | 0.0 |
| `d2ab8dd7-7670-408b-9044-cefce04ff9ca` | d2ab8dd7-7670-408b-9044-cefce04ff9ca:d2ab8dd7-7670-408b-9044-cefce04ff9ca.jsonl:14 | 14488 | 7296 | 93 | 1 | 4358 | 0.0 |
| `161992ec-af55-4921-b269-ca9889ef554c` | 161992ec-af55-4921-b269-ca9889ef554c:161992ec-af55-4921-b269-ca9889ef554c.jsonl:18 | 15093 | 7296 | 237 | 1 | 7091 | 0.0 |
| `9bca4d4e-fb93-4787-b6e7-bfab853c469a` | 9bca4d4e-fb93-4787-b6e7-bfab853c469a:9bca4d4e-fb93-4787-b6e7-bfab853c469a.jsonl:18 | 31364 | 11520 | 201 | 2 | 8723 | 0.0 |
| `aaff1ecc-9bb6-452d-b692-7f0a494d3adb` | aaff1ecc-9bb6-452d-b692-7f0a494d3adb:aaff1ecc-9bb6-452d-b692-7f0a494d3adb.jsonl:22 | 14256 | 7296 | 109 | 1 | 5357 | 0.0 |
| `b8cee90c-67b7-48a4-afea-a56fe253e21b` | b8cee90c-67b7-48a4-afea-a56fe253e21b:b8cee90c-67b7-48a4-afea-a56fe253e21b.jsonl:18 | 15456 | 7296 | 287 | 1 | 8158 | 0.0 |
| `23fb91d1-060d-4076-a020-97efd81d312b` | 23fb91d1-060d-4076-a020-97efd81d312b:23fb91d1-060d-4076-a020-97efd81d312b.jsonl:22 | 12634 | 7296 | 88 | 1 | 5379 | 0.0 |
| `7b949c61-51d5-4d93-9567-08eaf622b048` | 7b949c61-51d5-4d93-9567-08eaf622b048:7b949c61-51d5-4d93-9567-08eaf622b048.jsonl:15 | 13148 | 7296 | 241 | 1 | 7340 | 0.0 |
| `aab9fb05-811f-4c5e-8aff-fbd0aae10caf` | aab9fb05-811f-4c5e-8aff-fbd0aae10caf:aab9fb05-811f-4c5e-8aff-fbd0aae10caf.jsonl:19 | 13484 | 4224 | 402 | 1 | 10306 | 0.0 |
| `78ec5760-cb25-468c-814c-5ea11a2fde68` | 78ec5760-cb25-468c-814c-5ea11a2fde68:78ec5760-cb25-468c-814c-5ea11a2fde68.jsonl:18 | 13602 | 4224 | 136 | 1 | 5206 | 0.0 |
| `7cf5371b-2744-4265-89e7-d61b09196199` | 7cf5371b-2744-4265-89e7-d61b09196199:7cf5371b-2744-4265-89e7-d61b09196199.jsonl:21 | 29658 | 8448 | 523 | 2 | 15131 | 0.0 |
| `f240652b-b083-4292-929f-8f1deae8773d` | f240652b-b083-4292-929f-8f1deae8773d:f240652b-b083-4292-929f-8f1deae8773d.jsonl:17 | 11952 | 4224 | 603 | 1 | 13622 | 0.0 |
| `e19d7a81-1078-442b-9cc5-d823d97b73b3` | e19d7a81-1078-442b-9cc5-d823d97b73b3:e19d7a81-1078-442b-9cc5-d823d97b73b3.jsonl:18 | 10847 | 4224 | 244 | 1 | 7370 | 0.0 |
| `046dce18-a7d6-4192-9849-a94d163e8f43` | 未记录 | 未知 | 未知 | 未知 | 未知 | 未知 | 0.0 |
| **总计** | 186 条用量记录 | **2886043** | **1288576** | **41606** | **235** | **1497484** | **0.0（1 个任务未记录）** |

## 推进窗口

| 窗口 | 起止游戏秒 | 推进秒 | 人数 | 最低生命 | 最低呼吸 | 最高压力 | 食物起始 → 结束 | 异常 | 收尾核验 | 证据位置 |
|---|---|---:|---|---:|---:|---:|---|---|---|---|
| a01 | 53.1 → 98.2 | 45.1 | 3 → 3 | 100.0 | 100.0 | 4.8 | world0:16000 kcal; items=1 → world0:16000 kcal; items=1 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a01.jsonl（16 行） |
| a02 | 98.2 → 176.5 | 78.3 | 3 → 3 | 100.0 | 100.0 | 1.8 | world0:16000 kcal; items=1 → world0:16000 kcal; items=1 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a02.jsonl（26 行） |
| a03 | 176.5 → 271.6 | 95.1 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:16000 kcal; items=1 → world0:17600 kcal; items=3 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a03.jsonl（31 行） |
| a04 | 271.6 → 328.8 | 57.2 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:17600 kcal; items=3 → world0:17600 kcal; items=3 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a04.jsonl（21 行） |
| a05 | 328.8 → 406.8 | 78.0 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:17600 kcal; items=3 → world0:17600 kcal; items=3 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a05.jsonl（27 行） |
| a06 | 406.8 → 460.8 | 54.0 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:17600 kcal; items=3 → world0:18400 kcal; items=4 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a06.jsonl（19 行） |
| a07 | 460.8 → 595.8 | 135.0 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:18400 kcal; items=4 → world0:15621 kcal; items=2 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a07.jsonl（45 行） |
| a08 | 595.8 → 791.8 | 195.9 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:15621 kcal; items=2 → world0:16519 kcal; items=4 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a08.jsonl（64 行） |
| a09 | 791.8 → 983.1 | 191.4 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:16519 kcal; items=4 → world0:15468 kcal; items=3 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a09.jsonl（63 行） |
| a10 | 983.1 → 1172.4 | 189.3 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:15468 kcal; items=3 → world0:14073 kcal; items=3 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a10.jsonl（62 行） |
| a11 | 1172.4 → 1363.1 | 190.7 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:14073 kcal; items=3 → world0:14073 kcal; items=3 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a11.jsonl（63 行） |
| a12 | 1363.1 → 1620.6 | 257.5 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:14073 kcal; items=3 → world0:15465 kcal; items=6 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a12.jsonl（83 行） |
| a13 | 1620.6 → 1832.9 | 212.2 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:15465 kcal; items=6 → world0:15465 kcal; items=6 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a13.jsonl（70 行） |
| a14 | 1832.9 → 2063.8 | 231.0 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:15465 kcal; items=6 → world0:16353 kcal; items=9 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a14.jsonl（75 行） |
| a15 | 2063.8 → 2280.3 | 216.5 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:16353 kcal; items=9 → world0:17153 kcal; items=10 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a15.jsonl（70 行） |
| a16 | 2280.3 → 2468.1 | 187.8 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:17153 kcal; items=10 → world0:16353 kcal; items=9 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a16.jsonl（62 行） |
| a17 | 2468.1 → 2616.8 | 148.6 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:16353 kcal; items=9 → world0:15553 kcal; items=8 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a17.jsonl（49 行） |
| a18 | 2620.1 → 2726.6 | 106.5 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:15553 kcal; items=8 → world0:14753 kcal; items=7 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a18.jsonl（36 行） |
| a19 | 2726.6 → 2893.1 | 166.5 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:14753 kcal; items=7 → world0:15136 kcal; items=8 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a19.jsonl（55 行） |
| a20 | 2893.1 → 3075.7 | 182.6 | 3 → 3 | 100.0 | 100.0 | 0.5 | world0:15136 kcal; items=8 → world0:14118 kcal; items=8 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a20.jsonl（60 行） |
| a21 | 3075.7 → 3291.0 | 215.3 | 3 → 3 | 100.0 | 100.0 | 1.2 | world0:14118 kcal; items=8 → world0:12885 kcal; items=8 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a21.jsonl（70 行） |
| a22 | 3291.0 → 3553.9 | 262.9 | 3 → 3 | 100.0 | 100.0 | 0.6 | world0:12885 kcal; items=8 → world0:14511 kcal; items=13 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a22.jsonl（85 行） |
| a23 | 3553.9 → 3875.0 | 321.1 | 3 → 3 | 100.0 | 71.9 | 1.9 | world0:14511 kcal; items=13 → world0:18110 kcal; items=19 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a23.jsonl（104 行） |
| a24 | 3875.0 → 4186.4 | 311.4 | 3 → 3 | 100.0 | 73.5 | 5.9 | world0:18110 kcal; items=19 → world0:17721 kcal; items=20 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a24.jsonl（100 行） |
| a25 | 4186.4 → 4393.9 | 207.5 | 3 → 3 | 100.0 | 67.1 | 8.9 | world0:17721 kcal; items=20 → world0:16704 kcal; items=20 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a25.jsonl（68 行） |
| a26 | 4393.9 → 4638.2 | 244.3 | 3 → 3 | 100.0 | 62.0 | 13.5 | world0:16704 kcal; items=20 → world0:15662 kcal; items=20 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a26.jsonl（79 行） |
| a27 | 4638.2 → 4816.0 | 177.8 | 3 → 3 | 100.0 | 75.6 | 13.8 | world0:15662 kcal; items=20 → world0:15706 kcal; items=7 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a27.jsonl（59 行） |
| a28 | 4816.0 → 5194.3 | 378.3 | 3 → 3 | 100.0 | 62.2 | 11.5 | world0:15706 kcal; items=7 → world0:13745 kcal; items=3 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a28.jsonl（121 行） |
| a29 | 5194.3 → 5460.4 | 266.1 | 3 → 3 | 100.0 | 63.3 | 6.5 | world0:13745 kcal; items=3 → world0:14106 kcal; items=2 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a29.jsonl（86 行） |
| a30 | 5460.4 → 5791.3 | 330.9 | 3 → 3 | 100.0 | 82.5 | 4.4 | world0:14106 kcal; items=2 → world0:15664 kcal; items=2 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a30.jsonl（107 行） |
| a31 | 5791.3 → 5871.3 | 80.0 | 3 → 3 | 100.0 | 99.5 | 2.7 | world0:15664 kcal; items=2 → world0:16464 kcal; items=3 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a31.jsonl（28 行） |
| a32 | 5871.3 → 6040.6 | 169.3 | 3 → 3 | 100.0 | 94.5 | 2.1 | world0:16464 kcal; items=3 → world0:15421 kcal; items=3 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a32.jsonl（56 行） |
| a33 | 6040.6 → 6266.5 | 225.9 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:15421 kcal; items=3 → world0:14821 kcal; items=2 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a33.jsonl（73 行） |
| a34 | 6266.5 → 6460.5 | 194.0 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:14821 kcal; items=2 → world0:13818 kcal; items=2 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a34.jsonl（63 行） |
| a35 | 6460.5 → 6697.6 | 237.1 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:13818 kcal; items=2 → world0:13432 kcal; items=3 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a35.jsonl（77 行） |
| a36 | 6697.6 → 6991.6 | 294.0 | 3 → 3 | 100.0 | 94.9 | 0.2 | world0:13432 kcal; items=3 → world0:12311 kcal; items=3 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a36.jsonl（95 行） |
| a37 | 6991.6 → 7157.8 | 166.2 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:12311 kcal; items=3 → world0:11398 kcal; items=4 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a37.jsonl（55 行） |
| a38 | 7157.8 → 7286.4 | 128.6 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:11398 kcal; items=4 → world0:11279 kcal; items=4 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a38.jsonl（43 行） |
| a39 | 7286.4 → 7430.4 | 144.0 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:11279 kcal; items=4 → world0:12511 kcal; items=4 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a39.jsonl（46 行） |
| a40 | 7430.4 → 8045.5 | 615.1 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:12511 kcal; items=4 → world0:15911 kcal; items=4 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a40.jsonl（194 行） |
| a41 | 8045.5 → 8311.3 | 265.8 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:15911 kcal; items=4 → world0:14079 kcal; items=5 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a41.jsonl（86 行） |
| a42 | 8311.3 → 8926.8 | 615.5 | 3 → 3 | 100.0 | 96.0 | 0.4 | world0:14079 kcal; items=5 → world0:13215 kcal; items=4 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a42.jsonl（195 行） |
| a43 | 8926.8 → 9204.0 | 277.2 | 3 → 3 | 100.0 | 76.5 | 0.2 | world0:13215 kcal; items=4 → world0:12703 kcal; items=4 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a43.jsonl（90 行） |
| a44 | 9204.0 → 9499.9 | 295.9 | 3 → 3 | 100.0 | 96.0 | 0.0 | world0:12703 kcal; items=4 → world0:15088 kcal; items=7 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a44.jsonl（95 行） |
| a45 | 9499.9 → 9667.9 | 168.0 | 3 → 3 | 100.0 | 97.3 | 0.0 | world0:15088 kcal; items=7 → world0:14981 kcal; items=8 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a45.jsonl（55 行） |
| a46 | 9667.9 → 9789.3 | 121.4 | 3 → 3 | 100.0 | 100.0 | 0.2 | world0:14981 kcal; items=7 → world0:14608 kcal; items=9 | 推进未成功; 非标准结束原因 | 未知/未通过 | .bin/longrun/a46.jsonl（39 行） |
| a47 | 9789.3 → 9792.5 | 3.2 | 3 → 3 | 100.0 | 96.0 | 0.0 | world0:14608 kcal; items=9 → world0:14608 kcal; items=9 | 非标准结束原因 | paused=true 且速度恢复 | .bin/longrun/a47.jsonl（8 行） |
| a48 | 9792.5 → 9902.8 | 110.3 | 3 → 3 | 100.0 | 95.8 | 0.0 | world0:14608 kcal; items=9 → world0:15208 kcal; items=9 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a48.jsonl（37 行） |
| a49 | 9902.8 → 10237.3 | 334.5 | 3 → 3 | 100.0 | 95.6 | 1.0 | world0:15208 kcal; items=9 → world0:15839 kcal; items=10 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a49.jsonl（108 行） |
| a50 | 10237.3 → 10581.7 | 344.4 | 3 → 3 | 100.0 | 95.5 | 2.1 | world0:15839 kcal; items=10 → world0:16755 kcal; items=12 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a50.jsonl（110 行） |
| a51 | 10581.7 → 10757.4 | 175.7 | 3 → 3 | 100.0 | 95.6 | 1.1 | world0:16755 kcal; items=12 → world0:16155 kcal; items=11 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a51.jsonl（57 行） |
| a52 | 10757.4 → 10915.6 | 158.2 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:16155 kcal; items=11 → world0:16755 kcal; items=12 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a52.jsonl（52 行） |
| a53 | 10915.6 → 11050.0 | 134.4 | 3 → 3 | 100.0 | 83.1 | 0.0 | world0:16755 kcal; items=12 → world0:16155 kcal; items=10 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a53.jsonl（133 行） |
| a54 | 11050.0 → 11312.4 | 262.4 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:16155 kcal; items=10 → world0:16927 kcal; items=13 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a54.jsonl（84 行） |
| a55 | 11312.4 → 11506.5 | 194.1 | 3 → 3 | 100.0 | 97.1 | 0.0 | world0:16927 kcal; items=13 → world0:18327 kcal; items=14 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a55.jsonl（63 行） |
| a56 | 11506.5 → 11883.9 | 377.4 | 3 → 3 | 100.0 | 100.0 | 0.4 | world0:18327 kcal; items=14 → world0:18356 kcal; items=15 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a56.jsonl（120 行） |
| a57 | 11883.9 → 11887.2 | 3.3 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:18356 kcal; items=15 → world0:18315 kcal; items=15 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a57.jsonl（14 行） |
| a58 | 11887.2 → 12129.2 | 242.0 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:18315 kcal; items=15 → world0:17654 kcal; items=14 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a58.jsonl（78 行） |
| a59 | 12129.2 → 12205.9 | 76.7 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:17654 kcal; items=14 → world0:17584 kcal; items=14 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a59.jsonl（26 行） |
| a60 | 12205.9 → 12205.9 | 0.0 | 未知 → 未知 | 未知 | 未知 | 未知 | 未知 → 未知 | 推进未成功; 非标准结束原因 | 未知/未通过 | .bin/longrun/a60.jsonl（1 行） |
| a61 | 12205.9 → 12358.1 | 152.2 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:17584 kcal; items=14 → world0:16972 kcal; items=12 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a61.jsonl（50 行） |
| a62 | 12358.1 → 12572.3 | 214.1 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:16972 kcal; items=12 → world0:15098 kcal; items=10 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a62.jsonl（69 行） |
| a63 | 12572.3 → 12710.7 | 138.4 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:15098 kcal; items=10 → world0:15698 kcal; items=11 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a63.jsonl（46 行） |
| a64 | 12710.7 → 12867.4 | 156.7 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:15698 kcal; items=11 → world0:15098 kcal; items=10 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a64.jsonl（51 行） |
| a65 | 12867.4 → 13124.4 | 257.0 | 3 → 3 | 100.0 | 88.7 | 0.0 | world0:15098 kcal; items=10 → world0:16291 kcal; items=13 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a65.jsonl（83 行） |
| a66 | 13124.4 → 13295.4 | 171.0 | 3 → 3 | 100.0 | 89.5 | 0.0 | world0:16291 kcal; items=13 → world0:17442 kcal; items=14 | 推进未成功; 非标准结束原因 | 未知/未通过 | .bin/longrun/a66.jsonl（55 行） |
| a67 | 13295.4 → 13514.6 | 219.2 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:15598 kcal; items=13 → world0:14716 kcal; items=12 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a67.jsonl（71 行） |
| a68 | 13514.6 → 13708.7 | 194.1 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:14716 kcal; items=12 → world0:15316 kcal; items=13 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a68.jsonl（63 行） |
| a69 | 13708.7 → 13816.7 | 108.0 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:15316 kcal; items=13 → world0:14921 kcal; items=13 | 推进未成功; 非标准结束原因 | 未知/未通过 | .bin/longrun/a69.jsonl（80 行） |
| a70 | 13816.7 → 13837.2 | 20.5 | 3 → 3 | 100.0 | 97.1 | 0.0 | world0:14921 kcal; items=13 → world0:15521 kcal; items=13 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a70.jsonl（43 行） |
| a71 | 13837.2 → 14012.3 | 175.1 | 3 → 3 | 100.0 | 88.4 | 0.0 | world0:15521 kcal; items=13 → world0:15993 kcal; items=14 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a71.jsonl（125 行） |
| a72 | 14012.3 → 14272.9 | 260.6 | 3 → 3 | 100.0 | 89.6 | 0.0 | world0:15993 kcal; items=14 → world0:18064 kcal; items=17 | 推进未成功; 非标准结束原因 | 未知/未通过 | .bin/longrun/a72.jsonl（107 行） |
| a73 | 14272.9 → 14628.8 | 355.9 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:18064 kcal; items=17 → world0:17309 kcal; items=15 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a73.jsonl（122 行） |
| a74 | 14628.8 → 14945.2 | 316.4 | 3 → 3 | 100.0 | 100.0 | 0.2 | world0:17309 kcal; items=15 → world0:17860 kcal; items=14 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a74.jsonl（109 行） |
| a75 | 14945.2 → 15210.4 | 265.2 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:17860 kcal; items=14 → world0:20371 kcal; items=16 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a75.jsonl（88 行） |
| a76 | 15210.4 → 15355.8 | 145.4 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:20371 kcal; items=16 → world0:19376 kcal; items=16 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a76.jsonl（58 行） |
| a77 | 15355.8 → 15527.4 | 171.5 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:19376 kcal; items=16 → world0:20067 kcal; items=15 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a77.jsonl（76 行） |
| a78 | 15527.4 → 15802.5 | 275.1 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:20067 kcal; items=15 → world0:20095 kcal; items=13 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a78.jsonl（89 行） |
| a79 | 15802.5 → 15978.4 | 175.9 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:20095 kcal; items=13 → world0:20287 kcal; items=12 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a79.jsonl（65 行） |
| a80 | 15978.4 → 16309.3 | 330.9 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:20287 kcal; items=12 → world0:19086 kcal; items=13 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a80.jsonl（145 行） |
| a81 | 16309.3 → 16480.0 | 170.8 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:19086 kcal; items=13 → world0:19119 kcal; items=14 | 推进未成功; 非标准结束原因 | 未知/未通过 | .bin/longrun/a81.jsonl（73 行） |
| a82 | 16480.0 → 16480.3 | 0.3 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:19119 kcal; items=14 → world0:19119 kcal; items=14 | 推进未成功; 非标准结束原因 | 未知/未通过 | .bin/longrun/a82.jsonl（3 行） |
| a83 | 16480.3 → 16492.5 | 12.2 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:18156 kcal; items=13 → world0:18956 kcal; items=14 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a83.jsonl（29 行） |
| a84 | 16492.5 → 16633.3 | 140.8 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:18956 kcal; items=14 → world0:17339 kcal; items=12 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a84.jsonl（66 行） |
| a85 | 16633.3 → 16659.2 | 25.9 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:17339 kcal; items=12 → world0:17339 kcal; items=12 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a85.jsonl（13 行） |
| a86 | 16659.2 → 16970.4 | 311.2 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:17339 kcal; items=12 → world0:21858 kcal; items=14 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a86.jsonl（138 行） |
| a87 | 16971.7 → 16977.1 | 5.4 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:21858 kcal; items=14 → world0:21858 kcal; items=14 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a87.jsonl（14 行） |
| a88 | 16977.1 → 17598.1 | 621.0 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:21858 kcal; items=14 → world0:20959 kcal; items=12 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a88.jsonl（203 行） |
| a89 | 17598.1 → 18248.6 | 650.5 | 3 → 3 | 100.0 | 100.0 | 0.2 | world0:20959 kcal; items=12 → world0:25715 kcal; items=12 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a89.jsonl（211 行） |
| a90 | 18248.6 → 18934.2 | 685.6 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:25715 kcal; items=12 → world0:26712 kcal; items=13 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a90.jsonl（284 行） |
| a91 | 18934.2 → 18978.8 | 44.6 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:26712 kcal; items=13 → world0:26561 kcal; items=12 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a91.jsonl（24 行） |
| a92 | 18978.8 → 19155.2 | 176.4 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:26561 kcal; items=12 → world0:26166 kcal; items=11 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a92.jsonl（87 行） |
| a93 | 19155.2 → 19160.6 | 5.4 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:26166 kcal; items=11 → world0:26166 kcal; items=11 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a93.jsonl（10 行） |
| a94 | 19160.6 → 19341.1 | 180.5 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:26166 kcal; items=11 → world0:26960 kcal; items=12 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a94.jsonl（89 行） |
| a95 | 19341.1 → 19503.9 | 162.8 | 3 → 3 | 100.0 | 100.0 | 0.1 | world0:26960 kcal; items=12 → world0:28676 kcal; items=13 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a95.jsonl（106 行） |
| a96 | 19503.9 → 19537.3 | 33.4 | 3 → 3 | 100.0 | 100.0 | 0.3 | world0:28676 kcal; items=13 → world0:29276 kcal; items=12 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a96.jsonl（23 行） |
| a97 | 19537.3 → 19542.6 | 5.3 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:29276 kcal; items=12 → world0:29065 kcal; items=12 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a97.jsonl（25 行） |
| a98 | 19542.6 → 19618.1 | 75.4 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:29065 kcal; items=12 → world0:28559 kcal; items=10 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a98.jsonl（56 行） |
| a99 | 19618.1 → 19723.5 | 105.5 | 3 → 3 | 100.0 | 100.0 | 0.2 | world0:28559 kcal; items=10 → world0:28771 kcal; items=11 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a99.jsonl（70 行） |
| a100 | 19723.5 → 19838.9 | 115.4 | 3 → 3 | 100.0 | 100.0 | 0.1 | world0:28771 kcal; items=11 → world0:28771 kcal; items=11 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a100.jsonl（115 行） |
| a101 | 19838.9 → 19855.3 | 16.4 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:28771 kcal; items=11 → world0:28771 kcal; items=11 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a101.jsonl（70 行） |
| a102 | 19855.3 → 19858.1 | 2.8 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:28771 kcal; items=11 → world0:28771 kcal; items=11 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a102.jsonl（16 行） |
| a103 | 19858.1 → 20529.0 | 670.9 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:28771 kcal; items=11 → world0:28410 kcal; items=10 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a103.jsonl（520 行） |
| a104 | 20529.0 → 20635.1 | 106.1 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:28410 kcal; items=10 → world0:28800 kcal; items=10 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a104.jsonl（70 行） |
| a105 | 20635.1 → 21271.2 | 636.1 | 3 → 3 | 100.0 | 100.0 | 0.4 | world0:28800 kcal; items=10 → world0:29361 kcal; items=11 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a105.jsonl（246 行） |
| a106 | 21271.2 → 21896.5 | 625.3 | 3 → 3 | 100.0 | 100.0 | 0.2 | world0:29361 kcal; items=11 → world0:31671 kcal; items=12 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a106.jsonl（230 行） |
| a107 | 21896.5 → 22064.7 | 168.2 | 3 → 3 | 100.0 | 100.0 | 0.2 | world0:31671 kcal; items=12 → world0:34133 kcal; items=13 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a107.jsonl（79 行） |
| a108 | 22064.7 → 22709.4 | 644.7 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:34133 kcal; items=13 → world0:35152 kcal; items=13 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a108.jsonl（239 行） |
| a109 | 22709.4 → 22716.5 | 7.2 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:35152 kcal; items=13 → world0:35152 kcal; items=13 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a109.jsonl（25 行） |
| a110 | 22716.5 → 23326.7 | 610.1 | 3 → 3 | 100.0 | 100.0 | 0.4 | world0:35152 kcal; items=13 → world0:36865 kcal; items=14 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a110.jsonl（225 行） |
| a111 | 23326.7 → 23937.5 | 610.8 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:36865 kcal; items=14 → world0:38550 kcal; items=17 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a111.jsonl（188 行） |
| a112 | 23937.5 → 24416.7 | 479.1 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:38550 kcal; items=16 → world0:37362 kcal; items=14 | 未检测到阈值异常 | paused=true 且速度恢复 | .bin/longrun/a112.jsonl（182 行） |
| a113 | 24416.7 → 24436.0 | 19.3 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:37362 kcal; items=14 → world0:37362 kcal; items=15 | 推进未成功; 非标准结束原因 | 未知/未通过 | .bin/longrun/a113.jsonl（8 行） |
| a114 | 24436.0 → 25046.2 | 610.2 | 3 → 3 | 100.0 | 100.0 | 0.2 | world0:37362 kcal; items=15 → world0:40874 kcal; items=13 | 样本时游戏已暂停 | paused=true 且速度恢复 | .bin/longrun/a114.jsonl（197 行） |
| a115 | 25046.2 → 25046.2 | 0.0 | 未知 → 未知 | 未知 | 未知 | 未知 | 未知 → 未知 | 推进未成功; 非标准结束原因 | 未知/未通过 | .bin/longrun/a115.jsonl（1 行） |
| a116 | 25046.2 → 25058.9 | 12.7 | 3 → 3 | 100.0 | 100.0 | 0.0 | world0:40874 kcal; items=13 → world0:42468 kcal; items=14 | 未检测到阈值异常 | paused=true 且速度恢复 | .bin/longrun/a116.jsonl（23 行） |

推进窗口累计游戏秒为 25001.2。

健康阈值仅用于自动标记（生命 <90、呼吸 <20、压力 ≥50）。未写入推进 JSONL 的事件无法由本报告恢复。


## 图书馆管理员模型用量（librarian）

此表只统计独立审核记录（kind=librarian）。最后一列为所属任务的 simulationSeconds，按任务去重。

| TASK UUID | 来源行 | input | cached | output | calls | elapsedMs | 任务游戏秒 |
|---|---|---:|---:|---:|---:|---:|---:|
| `d312f1f3-a34b-43bb-8512-68b14b6fcc2a` | d312f1f3-a34b-43bb-8512-68b14b6fcc2a:d312f1f3-a34b-43bb-8512-68b14b6fcc2a.jsonl:21 | 9395 | 4224 | 221 | 1 | 7249 | 0.0 |
| `a13d971f-72fb-44fd-b8a5-3744f67201b0` | a13d971f-72fb-44fd-b8a5-3744f67201b0:a13d971f-72fb-44fd-b8a5-3744f67201b0.jsonl:23 | 7311 | 0 | 36 | 1 | 3282 | 0.0 |
| `ea85ca46-9927-4a53-96d5-3e0f74bc4077` | ea85ca46-9927-4a53-96d5-3e0f74bc4077:ea85ca46-9927-4a53-96d5-3e0f74bc4077.jsonl:28 | 7474 | 4224 | 48 | 1 | 3614 | 0.0 |
| `207d3f0c-fa07-4d6d-9863-2038d42aebf4` | 207d3f0c-fa07-4d6d-9863-2038d42aebf4:207d3f0c-fa07-4d6d-9863-2038d42aebf4.jsonl:22 | 7632 | 6400 | 52 | 1 | 3681 | 0.0 |
| `db5668b7-49c4-437b-8a83-0f1064406f56` | db5668b7-49c4-437b-8a83-0f1064406f56:db5668b7-49c4-437b-8a83-0f1064406f56.jsonl:21 | 7306 | 6400 | 38 | 1 | 3981 | 0.0 |
| `4154468b-33de-4c3b-b408-08019909a7d8` | 4154468b-33de-4c3b-b408-08019909a7d8:4154468b-33de-4c3b-b408-08019909a7d8.jsonl:29 | 9458 | 6528 | 188 | 1 | 6132 | 0.0 |
| `915ece3f-005f-414a-b991-ef6dbfa2cd60` | 915ece3f-005f-414a-b991-ef6dbfa2cd60:915ece3f-005f-414a-b991-ef6dbfa2cd60.jsonl:25 | 9885 | 6528 | 457 | 1 | 12081 | 0.0 |
| `47ef4382-50e1-41df-aa9d-ce4db1859b9e` | 47ef4382-50e1-41df-aa9d-ce4db1859b9e:47ef4382-50e1-41df-aa9d-ce4db1859b9e.jsonl:24 | 9119 | 4224 | 215 | 1 | 6363 | 0.0 |
| `164b182e-2888-4765-a56d-8a43fb017ab8` | 164b182e-2888-4765-a56d-8a43fb017ab8:164b182e-2888-4765-a56d-8a43fb017ab8.jsonl:35 | 9764 | 6528 | 400 | 1 | 9698 | 0.0 |
| `6990657b-0530-4781-9e66-a8862814a9c5` | 6990657b-0530-4781-9e66-a8862814a9c5:6990657b-0530-4781-9e66-a8862814a9c5.jsonl:32 | 9250 | 4224 | 49 | 1 | 3831 | 0.0 |
| `3038ab6b-3a35-4f48-aedb-3ef11faee551` | 3038ab6b-3a35-4f48-aedb-3ef11faee551:3038ab6b-3a35-4f48-aedb-3ef11faee551.jsonl:29 | 9899 | 6528 | 389 | 1 | 10748 | 0.0 |
| `bce41004-6a6d-4c48-88d2-9c88f05b086e` | bce41004-6a6d-4c48-88d2-9c88f05b086e:bce41004-6a6d-4c48-88d2-9c88f05b086e.jsonl:38 | 7648 | 6400 | 43 | 1 | 3297 | 0.0 |
| `e4ab35fc-72c3-418d-a98f-fca1e580e83e` | e4ab35fc-72c3-418d-a98f-fca1e580e83e:e4ab35fc-72c3-418d-a98f-fca1e580e83e.jsonl:19 | 7492 | 6400 | 49 | 1 | 3780 | 0.0 |
| `48a63364-78a8-447f-8680-1cfccb2bb9b4` | 48a63364-78a8-447f-8680-1cfccb2bb9b4:48a63364-78a8-447f-8680-1cfccb2bb9b4.jsonl:23 | 9579 | 6528 | 439 | 1 | 10697 | 0.0 |
| `ad16ad79-94b4-41cf-a280-47525597aabc` | ad16ad79-94b4-41cf-a280-47525597aabc:ad16ad79-94b4-41cf-a280-47525597aabc.jsonl:23 | 9763 | 6528 | 60 | 1 | 3681 | 0.0 |
| `df119e5a-5d48-4b82-afa1-cb2cc0860394` | df119e5a-5d48-4b82-afa1-cb2cc0860394:df119e5a-5d48-4b82-afa1-cb2cc0860394.jsonl:19 | 9702 | 6528 | 233 | 1 | 6697 | 0.0 |
| `c5c3e172-d694-43e4-a5a7-6ac44a0e7404` | c5c3e172-d694-43e4-a5a7-6ac44a0e7404:c5c3e172-d694-43e4-a5a7-6ac44a0e7404.jsonl:19 | 9246 | 4224 | 58 | 1 | 3714 | 0.0 |
| `5aacb8a8-6317-4b84-b54e-07ac15d5f0a6` | 5aacb8a8-6317-4b84-b54e-07ac15d5f0a6:5aacb8a8-6317-4b84-b54e-07ac15d5f0a6.jsonl:18 | 9699 | 4224 | 224 | 1 | 6564 | 0.0 |
| `c20829bf-11a7-4cea-8426-602c6d3db9e4` | c20829bf-11a7-4cea-8426-602c6d3db9e4:c20829bf-11a7-4cea-8426-602c6d3db9e4.jsonl:24 | 9723 | 4224 | 247 | 1 | 7015 | 0.0 |
| `a59008a5-270a-45e3-ba19-aac948870fcb` | a59008a5-270a-45e3-ba19-aac948870fcb:a59008a5-270a-45e3-ba19-aac948870fcb.jsonl:24 | 9381 | 6528 | 51 | 1 | 3330 | 0.0 |
| `8fcfaf57-4550-4546-8b3a-a5ab73ad308a` | 8fcfaf57-4550-4546-8b3a-a5ab73ad308a:8fcfaf57-4550-4546-8b3a-a5ab73ad308a.jsonl:20 | 9389 | 6528 | 205 | 1 | 6604 | 0.0 |
| `b391ef88-bc46-421c-a7b1-a377dd0072df` | b391ef88-bc46-421c-a7b1-a377dd0072df:b391ef88-bc46-421c-a7b1-a377dd0072df.jsonl:19 | 9819 | 6528 | 258 | 1 | 7098 | 0.0 |
| `161992ec-af55-4921-b269-ca9889ef554c` | 161992ec-af55-4921-b269-ca9889ef554c:161992ec-af55-4921-b269-ca9889ef554c.jsonl:19 | 9440 | 6528 | 290 | 1 | 8147 | 0.0 |
| `b8cee90c-67b7-48a4-afea-a56fe253e21b` | b8cee90c-67b7-48a4-afea-a56fe253e21b:b8cee90c-67b7-48a4-afea-a56fe253e21b.jsonl:19 | 8080 | 4224 | 49 | 1 | 3297 | 0.0 |
| `aab9fb05-811f-4c5e-8aff-fbd0aae10caf` | aab9fb05-811f-4c5e-8aff-fbd0aae10caf:aab9fb05-811f-4c5e-8aff-fbd0aae10caf.jsonl:20 | 9229 | 6528 | 227 | 1 | 6314 | 0.0 |
| `7cf5371b-2744-4265-89e7-d61b09196199` | 7cf5371b-2744-4265-89e7-d61b09196199:7cf5371b-2744-4265-89e7-d61b09196199.jsonl:22 | 9969 | 6528 | 238 | 1 | 6748 | 0.0 |
| `f240652b-b083-4292-929f-8f1deae8773d` | f240652b-b083-4292-929f-8f1deae8773d:f240652b-b083-4292-929f-8f1deae8773d.jsonl:18 | 7630 | 6400 | 50 | 1 | 3582 | 0.0 |
| `e19d7a81-1078-442b-9cc5-d823d97b73b3` | e19d7a81-1078-442b-9cc5-d823d97b73b3:e19d7a81-1078-442b-9cc5-d823d97b73b3.jsonl:19 | 7620 | 4224 | 156 | 1 | 5797 | 0.0 |
| `046dce18-a7d6-4192-9849-a94d163e8f43` | 046dce18-a7d6-4192-9849-a94d163e8f43:046dce18-a7d6-4192-9849-a94d163e8f43.jsonl:1 | 7748 | 4224 | 71 | 1 | 4559 | 0.0 |
| **总计** | 29 条用量记录 | **257650** | **159104** | **5041** | **29** | **171581** | **0.0** |

## 任务游戏时间（measurement）

| TASK UUID | simulationSeconds | 来源 |
|---|---:|---|
| `d353d5d4-a088-440e-b378-895135c760c7` | 未知 | 未知 |
| `dafd0808-ba67-47c6-8279-42895f21348a` | 0.0 | .bin/oni_helper/dafd0808-ba67-47c6-8279-42895f21348a.jsonl（kind=measurement） |
| `e7bc77ae-976b-4c6b-ab92-b1a658e506e8` | 0.0 | .bin/oni_helper/e7bc77ae-976b-4c6b-ab92-b1a658e506e8.jsonl（kind=measurement） |
| `b201e99e-bdf1-4592-8e42-ea749cd2eb3e` | 0.0 | .bin/oni_helper/b201e99e-bdf1-4592-8e42-ea749cd2eb3e.jsonl（kind=measurement） |
| `dfb0110b-b1c4-4ccb-aa16-28d81e94ad1a` | 0.0 | .bin/oni_helper/dfb0110b-b1c4-4ccb-aa16-28d81e94ad1a.jsonl（kind=measurement） |
| `f379cfb6-893f-4720-9e7a-e3c6a02e47f0` | 0.0 | .bin/oni_helper/f379cfb6-893f-4720-9e7a-e3c6a02e47f0.jsonl（kind=measurement） |
| `cf18e7eb-124c-4357-97c0-90465da7e291` | 0.0 | .bin/oni_helper/cf18e7eb-124c-4357-97c0-90465da7e291.jsonl（kind=measurement） |
| `2e0e02b4-60ed-4e04-8db4-02279e0db922` | 0.0 | .bin/oni_helper/2e0e02b4-60ed-4e04-8db4-02279e0db922.jsonl（kind=measurement） |
| `f9e0263f-c60d-4275-8256-e32dca3fcce5` | 0.0 | .bin/oni_helper/f9e0263f-c60d-4275-8256-e32dca3fcce5.jsonl（kind=measurement） |
| `fc43b103-03d4-43ad-8583-513142e1c58f` | 0.0 | .bin/oni_helper/fc43b103-03d4-43ad-8583-513142e1c58f.jsonl（kind=measurement） |
| `134b336a-4bab-4eb4-acc0-cd13a21c196c` | 0.0 | .bin/oni_helper/134b336a-4bab-4eb4-acc0-cd13a21c196c.jsonl（kind=measurement） |
| `d312f1f3-a34b-43bb-8512-68b14b6fcc2a` | 0.0 | .bin/oni_helper/d312f1f3-a34b-43bb-8512-68b14b6fcc2a.jsonl（kind=measurement） |
| `ddcbd689-92b7-49de-8d71-b34f205d6caa` | 0.0 | .bin/oni_helper/ddcbd689-92b7-49de-8d71-b34f205d6caa.jsonl（kind=measurement） |
| `7767b3fb-1f28-48c3-acf5-6b83c0b20e33` | 0.0 | .bin/oni_helper/7767b3fb-1f28-48c3-acf5-6b83c0b20e33.jsonl（kind=measurement） |
| `2a78808a-bb13-4aeb-8db5-228a522f9e34` | 0.0 | .bin/oni_helper/2a78808a-bb13-4aeb-8db5-228a522f9e34.jsonl（kind=measurement） |
| `93c18e2e-ac2f-4cf4-bc02-c98cb51d7e83` | 0.0 | .bin/oni_helper/93c18e2e-ac2f-4cf4-bc02-c98cb51d7e83.jsonl（kind=measurement） |
| `a13d971f-72fb-44fd-b8a5-3744f67201b0` | 0.0 | .bin/oni_helper/a13d971f-72fb-44fd-b8a5-3744f67201b0.jsonl（kind=measurement） |
| `570f2be9-3482-42dc-b142-98de3f6d1bac` | 0.0 | .bin/oni_helper/570f2be9-3482-42dc-b142-98de3f6d1bac.jsonl（kind=measurement） |
| `d321910f-8f7b-4b0d-9444-25cb0343c335` | 0.0 | .bin/oni_helper/d321910f-8f7b-4b0d-9444-25cb0343c335.jsonl（kind=measurement） |
| `3bba9b2c-a363-43a4-b47d-19ae5d5d04cd` | 0.0 | .bin/oni_helper/3bba9b2c-a363-43a4-b47d-19ae5d5d04cd.jsonl（kind=measurement） |
| `4b29c25c-edd3-42b9-b276-9a1cb7ad86ec` | 0.0 | .bin/oni_helper/4b29c25c-edd3-42b9-b276-9a1cb7ad86ec.jsonl（kind=measurement） |
| `ea85ca46-9927-4a53-96d5-3e0f74bc4077` | 0.0 | .bin/oni_helper/ea85ca46-9927-4a53-96d5-3e0f74bc4077.jsonl（kind=measurement） |
| `3448e12a-0a28-4c79-8298-45ae45014402` | 0.0 | .bin/oni_helper/3448e12a-0a28-4c79-8298-45ae45014402.jsonl（kind=measurement） |
| `207d3f0c-fa07-4d6d-9863-2038d42aebf4` | 0.0 | .bin/oni_helper/207d3f0c-fa07-4d6d-9863-2038d42aebf4.jsonl（kind=measurement） |
| `db5668b7-49c4-437b-8a83-0f1064406f56` | 0.0 | .bin/oni_helper/db5668b7-49c4-437b-8a83-0f1064406f56.jsonl（kind=measurement） |
| `51a25116-95b4-4add-9f43-aac399e4c57c` | 0.0 | .bin/oni_helper/51a25116-95b4-4add-9f43-aac399e4c57c.jsonl（kind=measurement） |
| `90c5c0ab-0f8d-47e8-a048-2152d6e0225d` | 0.0 | .bin/oni_helper/90c5c0ab-0f8d-47e8-a048-2152d6e0225d.jsonl（kind=measurement） |
| `9f71bd6c-3ed0-4d45-b429-e6dcd2a68b31` | 0.0 | .bin/oni_helper/9f71bd6c-3ed0-4d45-b429-e6dcd2a68b31.jsonl（kind=measurement） |
| `708e5c0d-ce49-4df7-8fd7-831b7d0e5190` | 0.0 | .bin/oni_helper/708e5c0d-ce49-4df7-8fd7-831b7d0e5190.jsonl（kind=measurement） |
| `17dc904d-4dd8-451c-a87a-1b4d8d98c1d5` | 0.0 | .bin/oni_helper/17dc904d-4dd8-451c-a87a-1b4d8d98c1d5.jsonl（kind=measurement） |
| `4908c5f3-ce48-48fe-8ce8-8db826ddb5b8` | 0.0 | .bin/oni_helper/4908c5f3-ce48-48fe-8ce8-8db826ddb5b8.jsonl（kind=measurement） |
| `78c4ca91-0e65-4801-943c-cc1760965916` | 0.0 | .bin/oni_helper/78c4ca91-0e65-4801-943c-cc1760965916.jsonl（kind=measurement） |
| `ee035ffb-965c-452f-9c63-9f02c8b6a9b3` | 0.0 | .bin/oni_helper/ee035ffb-965c-452f-9c63-9f02c8b6a9b3.jsonl（kind=measurement） |
| `01dcd500-4901-4faf-9afa-3f3bcf7cb1e3` | 0.0 | .bin/oni_helper/01dcd500-4901-4faf-9afa-3f3bcf7cb1e3.jsonl（kind=measurement） |
| `4cc9893d-6733-48c4-93a7-45af3724b7d8` | 0.0 | .bin/oni_helper/4cc9893d-6733-48c4-93a7-45af3724b7d8.jsonl（kind=measurement） |
| `d5757fd0-7322-47e1-96bd-77ac5120e28d` | 0.0 | .bin/oni_helper/d5757fd0-7322-47e1-96bd-77ac5120e28d.jsonl（kind=measurement） |
| `dd82165f-cf10-4396-bfe6-679a24de729b` | 0.0 | .bin/oni_helper/dd82165f-cf10-4396-bfe6-679a24de729b.jsonl（kind=measurement） |
| `c7313291-1a5f-4d37-adcd-9ecbc1f3f749` | 0.0 | .bin/oni_helper/c7313291-1a5f-4d37-adcd-9ecbc1f3f749.jsonl（kind=measurement） |
| `fcacb38b-3072-4fd7-a7d8-b849cc2fae00` | 0.0 | .bin/oni_helper/fcacb38b-3072-4fd7-a7d8-b849cc2fae00.jsonl（kind=measurement） |
| `38957ce1-601c-4696-a05c-28d3e4cf7ff8` | 0.0 | .bin/oni_helper/38957ce1-601c-4696-a05c-28d3e4cf7ff8.jsonl（kind=measurement） |
| `3ef9689a-3c9f-49a4-896a-973d06586718` | 0.0 | .bin/oni_helper/3ef9689a-3c9f-49a4-896a-973d06586718.jsonl（kind=measurement） |
| `4154468b-33de-4c3b-b408-08019909a7d8` | 0.0 | .bin/oni_helper/4154468b-33de-4c3b-b408-08019909a7d8.jsonl（kind=measurement） |
| `77e5cc64-49a1-4f76-a7dc-f884b38f87d4` | 0.0 | .bin/oni_helper/77e5cc64-49a1-4f76-a7dc-f884b38f87d4.jsonl（kind=measurement） |
| `a2b52e07-019e-400e-b86b-92b3055bde08` | 0.0 | .bin/oni_helper/a2b52e07-019e-400e-b86b-92b3055bde08.jsonl（kind=measurement） |
| `863d8795-cd45-44f3-b66e-7e014ed2c0a8` | 0.0 | .bin/oni_helper/863d8795-cd45-44f3-b66e-7e014ed2c0a8.jsonl（kind=measurement） |
| `83627ad0-326f-4b8a-a046-f4769cabf2f6` | 0.0 | .bin/oni_helper/83627ad0-326f-4b8a-a046-f4769cabf2f6.jsonl（kind=measurement） |
| `c7163b1c-617b-4e7c-8450-8d722e8e49f4` | 0.0 | .bin/oni_helper/c7163b1c-617b-4e7c-8450-8d722e8e49f4.jsonl（kind=measurement） |
| `64b1ea3c-3755-4fd5-9942-d463a2327b18` | 0.0 | .bin/oni_helper/64b1ea3c-3755-4fd5-9942-d463a2327b18.jsonl（kind=measurement） |
| `d5699b1f-c5c9-4eaa-a06c-cc3e3ba7ba8d` | 0.0 | .bin/oni_helper/d5699b1f-c5c9-4eaa-a06c-cc3e3ba7ba8d.jsonl（kind=measurement） |
| `ca4f247f-13ca-4768-9141-661bc6a8b4c4` | 0.0 | .bin/oni_helper/ca4f247f-13ca-4768-9141-661bc6a8b4c4.jsonl（kind=measurement） |
| `e0987b01-41fc-4766-8381-03e43d65ad87` | 0.0 | .bin/oni_helper/e0987b01-41fc-4766-8381-03e43d65ad87.jsonl（kind=measurement） |
| `d51052c7-0a83-40e7-856b-0db6d90225cc` | 0.0 | .bin/oni_helper/d51052c7-0a83-40e7-856b-0db6d90225cc.jsonl（kind=measurement） |
| `0c903d25-cb24-48e3-a3bf-3614e1991f96` | 0.0 | .bin/oni_helper/0c903d25-cb24-48e3-a3bf-3614e1991f96.jsonl（kind=measurement） |
| `915ece3f-005f-414a-b991-ef6dbfa2cd60` | 0.0 | .bin/oni_helper/915ece3f-005f-414a-b991-ef6dbfa2cd60.jsonl（kind=measurement） |
| `bf76f74a-09f9-4bbb-8511-bb34d7ae500c` | 0.0 | .bin/oni_helper/bf76f74a-09f9-4bbb-8511-bb34d7ae500c.jsonl（kind=measurement） |
| `fe7791a9-e13f-4e48-940a-cd4f8222cd14` | 0.0 | .bin/oni_helper/fe7791a9-e13f-4e48-940a-cd4f8222cd14.jsonl（kind=measurement） |
| `ff8a5722-ddc7-49a6-889d-aab59cbb560e` | 0.0 | .bin/oni_helper/ff8a5722-ddc7-49a6-889d-aab59cbb560e.jsonl（kind=measurement） |
| `cf89ddd6-2b07-4a4d-887f-cfafd8c1d03a` | 0.0 | .bin/oni_helper/cf89ddd6-2b07-4a4d-887f-cfafd8c1d03a.jsonl（kind=measurement） |
| `ee8271c1-343a-47bd-923c-1bd3c283dbb8` | 0.0 | .bin/oni_helper/ee8271c1-343a-47bd-923c-1bd3c283dbb8.jsonl（kind=measurement） |
| `616b0489-709f-4ff4-b79e-12d527bfb9bb` | 0.0 | .bin/oni_helper/616b0489-709f-4ff4-b79e-12d527bfb9bb.jsonl（kind=measurement） |
| `6fef0ee8-ec60-4814-a992-1bc1cd655fe4` | 0.0 | .bin/oni_helper/6fef0ee8-ec60-4814-a992-1bc1cd655fe4.jsonl（kind=measurement） |
| `b9309f88-2890-450a-a8ce-27cba99dbf58` | 0.0 | .bin/oni_helper/b9309f88-2890-450a-a8ce-27cba99dbf58.jsonl（kind=measurement） |
| `7e80f6b0-209f-4fb6-a207-03822ec715cb` | 0.0 | .bin/oni_helper/7e80f6b0-209f-4fb6-a207-03822ec715cb.jsonl（kind=measurement） |
| `d06646c1-3308-4745-9ef9-2bdd5c54c197` | 0.0 | .bin/oni_helper/d06646c1-3308-4745-9ef9-2bdd5c54c197.jsonl（kind=measurement） |
| `35ab61e5-77d4-4d14-95ed-59d59e21dd39` | 0.0 | .bin/oni_helper/35ab61e5-77d4-4d14-95ed-59d59e21dd39.jsonl（kind=measurement） |
| `f8e47f80-9a5c-4e55-a945-0dcb2f7b5b24` | 0.0 | .bin/oni_helper/f8e47f80-9a5c-4e55-a945-0dcb2f7b5b24.jsonl（kind=measurement） |
| `4913274c-00b8-450d-b190-12c53145966f` | 0.0 | .bin/oni_helper/4913274c-00b8-450d-b190-12c53145966f.jsonl（kind=measurement） |
| `60abead2-6674-4265-b9d8-d949e406e073` | 0.0 | .bin/oni_helper/60abead2-6674-4265-b9d8-d949e406e073.jsonl（kind=measurement） |
| `47ef4382-50e1-41df-aa9d-ce4db1859b9e` | 0.0 | .bin/oni_helper/47ef4382-50e1-41df-aa9d-ce4db1859b9e.jsonl（kind=measurement） |
| `20bb073d-aaa2-4caf-a5ed-74b8d3884da4` | 0.0 | .bin/oni_helper/20bb073d-aaa2-4caf-a5ed-74b8d3884da4.jsonl（kind=measurement） |
| `aa444f8e-1b23-4760-8df2-d7ecb5715ae1` | 0.0 | .bin/oni_helper/aa444f8e-1b23-4760-8df2-d7ecb5715ae1.jsonl（kind=measurement） |
| `66b8e170-73fe-4a02-97ed-bf24a4e5a293` | 0.0 | .bin/oni_helper/66b8e170-73fe-4a02-97ed-bf24a4e5a293.jsonl（kind=measurement） |
| `164b182e-2888-4765-a56d-8a43fb017ab8` | 0.0 | .bin/oni_helper/164b182e-2888-4765-a56d-8a43fb017ab8.jsonl（kind=measurement） |
| `4f3709f6-6fc5-4166-82d2-e9c2ad679bb9` | 0.0 | .bin/oni_helper/4f3709f6-6fc5-4166-82d2-e9c2ad679bb9.jsonl（kind=measurement） |
| `27e26176-2261-4a68-895f-3b80b96fbc20` | 0.0 | .bin/oni_helper/27e26176-2261-4a68-895f-3b80b96fbc20.jsonl（kind=measurement） |
| `17a1e106-26ac-4715-b790-972f307343ea` | 0.0 | .bin/oni_helper/17a1e106-26ac-4715-b790-972f307343ea.jsonl（kind=measurement） |
| `6990657b-0530-4781-9e66-a8862814a9c5` | 0.0 | .bin/oni_helper/6990657b-0530-4781-9e66-a8862814a9c5.jsonl（kind=measurement） |
| `6e083953-aa4d-49bd-b798-f2df5b8d65d9` | 0.0 | .bin/oni_helper/6e083953-aa4d-49bd-b798-f2df5b8d65d9.jsonl（kind=measurement） |
| `1083c27e-7f3f-49e3-aa87-3fdb20bfa2d2` | 0.0 | .bin/oni_helper/1083c27e-7f3f-49e3-aa87-3fdb20bfa2d2.jsonl（kind=measurement） |
| `3038ab6b-3a35-4f48-aedb-3ef11faee551` | 0.0 | .bin/oni_helper/3038ab6b-3a35-4f48-aedb-3ef11faee551.jsonl（kind=measurement） |
| `81d3644d-cc30-4ff7-9201-8bd5a71b01ec` | 0.0 | .bin/oni_helper/81d3644d-cc30-4ff7-9201-8bd5a71b01ec.jsonl（kind=measurement） |
| `bce41004-6a6d-4c48-88d2-9c88f05b086e` | 0.0 | .bin/oni_helper/bce41004-6a6d-4c48-88d2-9c88f05b086e.jsonl（kind=measurement） |
| `b18bf233-3990-4825-aa9d-282aef0d4b6d` | 0.0 | .bin/oni_helper/b18bf233-3990-4825-aa9d-282aef0d4b6d.jsonl（kind=measurement） |
| `31db2296-48da-4e6b-aa16-cc0f2f0cfde7` | 0.0 | .bin/oni_helper/31db2296-48da-4e6b-aa16-cc0f2f0cfde7.jsonl（kind=measurement） |
| `5b7f4b69-8d9c-4d87-8129-b53348e3832d` | 0.0 | .bin/oni_helper/5b7f4b69-8d9c-4d87-8129-b53348e3832d.jsonl（kind=measurement） |
| `56fd7e75-45cb-4517-aab6-128f68591bf4` | 0.0 | .bin/oni_helper/56fd7e75-45cb-4517-aab6-128f68591bf4.jsonl（kind=measurement） |
| `6944bc10-5cfa-433e-80d5-ad0703895124` | 0.0 | .bin/oni_helper/6944bc10-5cfa-433e-80d5-ad0703895124.jsonl（kind=measurement） |
| `3e8cb2d5-478b-4c6f-a919-8a1ec295e98e` | 0.0 | .bin/oni_helper/3e8cb2d5-478b-4c6f-a919-8a1ec295e98e.jsonl（kind=measurement） |
| `8cd10a57-187d-4a7e-b380-57be7e2917f5` | 0.0 | .bin/oni_helper/8cd10a57-187d-4a7e-b380-57be7e2917f5.jsonl（kind=measurement） |
| `782b0974-ad05-4ed2-a049-0f3b7dbf3187` | 0.0 | .bin/oni_helper/782b0974-ad05-4ed2-a049-0f3b7dbf3187.jsonl（kind=measurement） |
| `ae1a5a6f-0206-4916-b652-652fa59fc082` | 0.0 | .bin/oni_helper/ae1a5a6f-0206-4916-b652-652fa59fc082.jsonl（kind=measurement） |
| `0afea72a-96f9-4e40-a881-42dd3aab2e6b` | 0.0 | .bin/oni_helper/0afea72a-96f9-4e40-a881-42dd3aab2e6b.jsonl（kind=measurement） |
| `e3d6ecae-0352-4d06-b802-3c475b864199` | 0.0 | .bin/oni_helper/e3d6ecae-0352-4d06-b802-3c475b864199.jsonl（kind=measurement） |
| `e4ab35fc-72c3-418d-a98f-fca1e580e83e` | 0.0 | .bin/oni_helper/e4ab35fc-72c3-418d-a98f-fca1e580e83e.jsonl（kind=measurement） |
| `48fb32a3-bc88-4d1a-882e-f389f3bae538` | 0.0 | .bin/oni_helper/48fb32a3-bc88-4d1a-882e-f389f3bae538.jsonl（kind=measurement） |
| `c091e422-4697-407c-ad69-ad953c42d40c` | 0.0 | .bin/oni_helper/c091e422-4697-407c-ad69-ad953c42d40c.jsonl（kind=measurement） |
| `071e5c3a-0f88-4b2f-8d10-d58d30ea3e5f` | 0.0 | .bin/oni_helper/071e5c3a-0f88-4b2f-8d10-d58d30ea3e5f.jsonl（kind=measurement） |
| `33f6354d-c1f9-40fd-8c97-f1af3438c447` | 0.0 | .bin/oni_helper/33f6354d-c1f9-40fd-8c97-f1af3438c447.jsonl（kind=measurement） |
| `48a63364-78a8-447f-8680-1cfccb2bb9b4` | 0.0 | .bin/oni_helper/48a63364-78a8-447f-8680-1cfccb2bb9b4.jsonl（kind=measurement） |
| `81f2170c-17e5-4b6a-b0f6-da14ec641bdf` | 0.0 | .bin/oni_helper/81f2170c-17e5-4b6a-b0f6-da14ec641bdf.jsonl（kind=measurement） |
| `65452d68-0edf-4afc-918d-07212868cafc` | 0.0 | .bin/oni_helper/65452d68-0edf-4afc-918d-07212868cafc.jsonl（kind=measurement） |
| `55bc7389-c8ee-4c04-bad8-f25d52b944ed` | 0.0 | .bin/oni_helper/55bc7389-c8ee-4c04-bad8-f25d52b944ed.jsonl（kind=measurement） |
| `fd3ae34e-ae23-4560-9ec3-8cc759f2c772` | 0.0 | .bin/oni_helper/fd3ae34e-ae23-4560-9ec3-8cc759f2c772.jsonl（kind=measurement） |
| `98280ac0-6803-40b1-baea-4a4c2bd5d706` | 0.0 | .bin/oni_helper/98280ac0-6803-40b1-baea-4a4c2bd5d706.jsonl（kind=measurement） |
| `61dfdced-9532-4991-9251-80d67c12b2ca` | 0.0 | .bin/oni_helper/61dfdced-9532-4991-9251-80d67c12b2ca.jsonl（kind=measurement） |
| `147c318b-0830-4201-a573-76e9f76f0567` | 0.0 | .bin/oni_helper/147c318b-0830-4201-a573-76e9f76f0567.jsonl（kind=measurement） |
| `ad16ad79-94b4-41cf-a280-47525597aabc` | 0.0 | .bin/oni_helper/ad16ad79-94b4-41cf-a280-47525597aabc.jsonl（kind=measurement） |
| `5c8076da-edbe-4df6-b802-e4299eabf10d` | 0.0 | .bin/oni_helper/5c8076da-edbe-4df6-b802-e4299eabf10d.jsonl（kind=measurement） |
| `df119e5a-5d48-4b82-afa1-cb2cc0860394` | 0.0 | .bin/oni_helper/df119e5a-5d48-4b82-afa1-cb2cc0860394.jsonl（kind=measurement） |
| `7afce1cd-15da-4e35-8ac4-f84d46c87ffe` | 0.0 | .bin/oni_helper/7afce1cd-15da-4e35-8ac4-f84d46c87ffe.jsonl（kind=measurement） |
| `befe8b20-0111-4b79-8f2a-c65ce0f664d1` | 0.0 | .bin/oni_helper/befe8b20-0111-4b79-8f2a-c65ce0f664d1.jsonl（kind=measurement） |
| `1e61203d-4d7f-4e2b-9b23-20d6a4b27f50` | 0.0 | .bin/oni_helper/1e61203d-4d7f-4e2b-9b23-20d6a4b27f50.jsonl（kind=measurement） |
| `70a89153-9f89-4d4a-80ce-fe7ff4f3264d` | 0.0 | .bin/oni_helper/70a89153-9f89-4d4a-80ce-fe7ff4f3264d.jsonl（kind=measurement） |
| `0e678313-0d89-4597-98cb-47403b764f37` | 0.0 | .bin/oni_helper/0e678313-0d89-4597-98cb-47403b764f37.jsonl（kind=measurement） |
| `52d7ad2a-0c28-4b87-a984-c406ee94c6d6` | 0.0 | .bin/oni_helper/52d7ad2a-0c28-4b87-a984-c406ee94c6d6.jsonl（kind=measurement） |
| `c8d4e0dd-458a-473f-9d6a-507d66ec2ff8` | 0.0 | .bin/oni_helper/c8d4e0dd-458a-473f-9d6a-507d66ec2ff8.jsonl（kind=measurement） |
| `928d56b0-6d03-4ab2-afa0-e68afb14014f` | 0.0 | .bin/oni_helper/928d56b0-6d03-4ab2-afa0-e68afb14014f.jsonl（kind=measurement） |
| `8f4c7fbb-080e-4fb5-915a-ea05e4ef7707` | 0.0 | .bin/oni_helper/8f4c7fbb-080e-4fb5-915a-ea05e4ef7707.jsonl（kind=measurement） |
| `07c1c055-586a-4989-988f-e0bf9d01d2c9` | 0.0 | .bin/oni_helper/07c1c055-586a-4989-988f-e0bf9d01d2c9.jsonl（kind=measurement） |
| `41cbf5d0-6895-4947-b501-47ffa6d75495` | 0.0 | .bin/oni_helper/41cbf5d0-6895-4947-b501-47ffa6d75495.jsonl（kind=measurement） |
| `bfeb2ccf-d90a-4ca7-96bc-c1d570122c69` | 0.0 | .bin/oni_helper/bfeb2ccf-d90a-4ca7-96bc-c1d570122c69.jsonl（kind=measurement） |
| `5a2f68ca-3a32-43fc-8dfa-e50966d21a9b` | 0.0 | .bin/oni_helper/5a2f68ca-3a32-43fc-8dfa-e50966d21a9b.jsonl（kind=measurement） |
| `c5c3e172-d694-43e4-a5a7-6ac44a0e7404` | 0.0 | .bin/oni_helper/c5c3e172-d694-43e4-a5a7-6ac44a0e7404.jsonl（kind=measurement） |
| `6b1bcdfe-a34c-4813-8e52-d038fc870237` | 0.0 | .bin/oni_helper/6b1bcdfe-a34c-4813-8e52-d038fc870237.jsonl（kind=measurement） |
| `afcdfe4a-296c-40dd-bb57-181e0510a3f1` | 0.0 | .bin/oni_helper/afcdfe4a-296c-40dd-bb57-181e0510a3f1.jsonl（kind=measurement） |
| `80c0d0c7-d22d-42c0-9f0c-427f9d19d2d2` | 0.0 | .bin/oni_helper/80c0d0c7-d22d-42c0-9f0c-427f9d19d2d2.jsonl（kind=measurement） |
| `5aacb8a8-6317-4b84-b54e-07ac15d5f0a6` | 0.0 | .bin/oni_helper/5aacb8a8-6317-4b84-b54e-07ac15d5f0a6.jsonl（kind=measurement） |
| `be13d14e-d757-4525-8d5d-1df7d7f47dc0` | 0.0 | .bin/oni_helper/be13d14e-d757-4525-8d5d-1df7d7f47dc0.jsonl（kind=measurement） |
| `e6b0e38b-7bcd-4778-bb38-d267355d10ea` | 0.0 | .bin/oni_helper/e6b0e38b-7bcd-4778-bb38-d267355d10ea.jsonl（kind=measurement） |
| `5cd33ed2-35f0-4b9a-b50c-81d6d8ee3587` | 0.0 | .bin/oni_helper/5cd33ed2-35f0-4b9a-b50c-81d6d8ee3587.jsonl（kind=measurement） |
| `86ecfd27-5a57-400a-bbc7-52b115851ea6` | 0.0 | .bin/oni_helper/86ecfd27-5a57-400a-bbc7-52b115851ea6.jsonl（kind=measurement） |
| `2e4141d6-73d7-4a8e-a68b-c4318dfea676` | 0.0 | .bin/oni_helper/2e4141d6-73d7-4a8e-a68b-c4318dfea676.jsonl（kind=measurement） |
| `b511cf5d-e216-4d09-9f5c-382c8abb2cde` | 0.0 | .bin/oni_helper/b511cf5d-e216-4d09-9f5c-382c8abb2cde.jsonl（kind=measurement） |
| `e81affea-1f76-4354-8e31-a7e3b9d70e06` | 0.0 | .bin/oni_helper/e81affea-1f76-4354-8e31-a7e3b9d70e06.jsonl（kind=measurement） |
| `b2bc5fb8-88c7-4888-8edd-cdfc5a5e0f71` | 0.0 | .bin/oni_helper/b2bc5fb8-88c7-4888-8edd-cdfc5a5e0f71.jsonl（kind=measurement） |
| `04f4a32b-ed31-4c3a-8dd0-2e4171f02535` | 0.0 | .bin/oni_helper/04f4a32b-ed31-4c3a-8dd0-2e4171f02535.jsonl（kind=measurement） |
| `f5785c4f-b134-48cb-8195-fef9f87a3b37` | 0.0 | .bin/oni_helper/f5785c4f-b134-48cb-8195-fef9f87a3b37.jsonl（kind=measurement） |
| `06d9b73c-5984-45ad-9542-a0901e44d989` | 0.0 | .bin/oni_helper/06d9b73c-5984-45ad-9542-a0901e44d989.jsonl（kind=measurement） |
| `be2b3c54-84a3-4d36-acce-e7c570043360` | 0.0 | .bin/oni_helper/be2b3c54-84a3-4d36-acce-e7c570043360.jsonl（kind=measurement） |
| `a9c7dd7a-4239-4c83-9a06-e189effc7f21` | 0.0 | .bin/oni_helper/a9c7dd7a-4239-4c83-9a06-e189effc7f21.jsonl（kind=measurement） |
| `1a8a9247-4317-41d7-8c48-4cfb684f2d0a` | 0.0 | .bin/oni_helper/1a8a9247-4317-41d7-8c48-4cfb684f2d0a.jsonl（kind=measurement） |
| `87250d15-ba10-438d-920a-03b9d82e4912` | 0.0 | .bin/oni_helper/87250d15-ba10-438d-920a-03b9d82e4912.jsonl（kind=measurement） |
| `c20829bf-11a7-4cea-8426-602c6d3db9e4` | 0.0 | .bin/oni_helper/c20829bf-11a7-4cea-8426-602c6d3db9e4.jsonl（kind=measurement） |
| `b47f4805-8efe-49b3-8404-b548a4756bee` | 0.0 | .bin/oni_helper/b47f4805-8efe-49b3-8404-b548a4756bee.jsonl（kind=measurement） |
| `f6637147-d2f8-4ffe-89fe-cea1cedb5bbb` | 0.0 | .bin/oni_helper/f6637147-d2f8-4ffe-89fe-cea1cedb5bbb.jsonl（kind=measurement） |
| `8f6643ea-9c0e-4747-9cca-f30f2f8850d0` | 0.0 | .bin/oni_helper/8f6643ea-9c0e-4747-9cca-f30f2f8850d0.jsonl（kind=measurement） |
| `8be137cd-140f-4827-aa75-0fcdde5feb2f` | 0.0 | .bin/oni_helper/8be137cd-140f-4827-aa75-0fcdde5feb2f.jsonl（kind=measurement） |
| `e612a8db-9951-40d6-9c76-6460ef320b54` | 0.0 | .bin/oni_helper/e612a8db-9951-40d6-9c76-6460ef320b54.jsonl（kind=measurement） |
| `a59008a5-270a-45e3-ba19-aac948870fcb` | 0.0 | .bin/oni_helper/a59008a5-270a-45e3-ba19-aac948870fcb.jsonl（kind=measurement） |
| `1f5ba77b-b5ba-4839-b6f0-6f8a9e5d7cff` | 0.0 | .bin/oni_helper/1f5ba77b-b5ba-4839-b6f0-6f8a9e5d7cff.jsonl（kind=measurement） |
| `8fcfaf57-4550-4546-8b3a-a5ab73ad308a` | 0.0 | .bin/oni_helper/8fcfaf57-4550-4546-8b3a-a5ab73ad308a.jsonl（kind=measurement） |
| `cd0ed9c3-54d2-402d-9bba-a1a5077ba1a5` | 0.0 | .bin/oni_helper/cd0ed9c3-54d2-402d-9bba-a1a5077ba1a5.jsonl（kind=measurement） |
| `a11aab03-d23d-4f10-a81c-9a77bbc50ffb` | 0.0 | .bin/oni_helper/a11aab03-d23d-4f10-a81c-9a77bbc50ffb.jsonl（kind=measurement） |
| `72c6df33-9897-4d27-806e-da27b617c343` | 0.0 | .bin/oni_helper/72c6df33-9897-4d27-806e-da27b617c343.jsonl（kind=measurement） |
| `c830cf4d-af9c-4a8a-94fe-9ed47cd454f5` | 0.0 | .bin/oni_helper/c830cf4d-af9c-4a8a-94fe-9ed47cd454f5.jsonl（kind=measurement） |
| `148e9131-5142-4b93-87b6-3d52f3f4c749` | 0.0 | .bin/oni_helper/148e9131-5142-4b93-87b6-3d52f3f4c749.jsonl（kind=measurement） |
| `3b236e13-eb11-450a-bb84-aca65406287b` | 0.0 | .bin/oni_helper/3b236e13-eb11-450a-bb84-aca65406287b.jsonl（kind=measurement） |
| `86620267-b372-44a1-b17a-4dfe03c6c7b0` | 0.0 | .bin/oni_helper/86620267-b372-44a1-b17a-4dfe03c6c7b0.jsonl（kind=measurement） |
| `fac74626-7052-498e-ab93-7ef7d3ffdf6b` | 0.0 | .bin/oni_helper/fac74626-7052-498e-ab93-7ef7d3ffdf6b.jsonl（kind=measurement） |
| `8806585c-524d-4c47-adc4-9b0d565e5d80` | 0.0 | .bin/oni_helper/8806585c-524d-4c47-adc4-9b0d565e5d80.jsonl（kind=measurement） |
| `fccbba92-5745-4136-a14c-ee01c8ba1a1d` | 0.0 | .bin/oni_helper/fccbba92-5745-4136-a14c-ee01c8ba1a1d.jsonl（kind=measurement） |
| `69674fbe-98ca-46d4-923f-ec1e3f907e2e` | 0.0 | .bin/oni_helper/69674fbe-98ca-46d4-923f-ec1e3f907e2e.jsonl（kind=measurement） |
| `3f23a8c1-307d-408f-b237-6ba147ac7fad` | 0.0 | .bin/oni_helper/3f23a8c1-307d-408f-b237-6ba147ac7fad.jsonl（kind=measurement） |
| `f44d02f9-8a24-4aff-b38c-319955b86c0c` | 0.0 | .bin/oni_helper/f44d02f9-8a24-4aff-b38c-319955b86c0c.jsonl（kind=measurement） |
| `c2702e00-6237-426d-b1af-b8896b32ad20` | 0.0 | .bin/oni_helper/c2702e00-6237-426d-b1af-b8896b32ad20.jsonl（kind=measurement） |
| `5e5db64e-0573-4ad7-b2e8-a41d24956842` | 0.0 | .bin/oni_helper/5e5db64e-0573-4ad7-b2e8-a41d24956842.jsonl（kind=measurement） |
| `8f04d3f3-5ecb-4936-90b4-85039970efe9` | 0.0 | .bin/oni_helper/8f04d3f3-5ecb-4936-90b4-85039970efe9.jsonl（kind=measurement） |
| `b391ef88-bc46-421c-a7b1-a377dd0072df` | 0.0 | .bin/oni_helper/b391ef88-bc46-421c-a7b1-a377dd0072df.jsonl（kind=measurement） |
| `38b70100-3294-447c-8e1f-e191b9703e60` | 0.0 | .bin/oni_helper/38b70100-3294-447c-8e1f-e191b9703e60.jsonl（kind=measurement） |
| `d2ab8dd7-7670-408b-9044-cefce04ff9ca` | 0.0 | .bin/oni_helper/d2ab8dd7-7670-408b-9044-cefce04ff9ca.jsonl（kind=measurement） |
| `161992ec-af55-4921-b269-ca9889ef554c` | 0.0 | .bin/oni_helper/161992ec-af55-4921-b269-ca9889ef554c.jsonl（kind=measurement） |
| `9bca4d4e-fb93-4787-b6e7-bfab853c469a` | 0.0 | .bin/oni_helper/9bca4d4e-fb93-4787-b6e7-bfab853c469a.jsonl（kind=measurement） |
| `aaff1ecc-9bb6-452d-b692-7f0a494d3adb` | 0.0 | .bin/oni_helper/aaff1ecc-9bb6-452d-b692-7f0a494d3adb.jsonl（kind=measurement） |
| `b8cee90c-67b7-48a4-afea-a56fe253e21b` | 0.0 | .bin/oni_helper/b8cee90c-67b7-48a4-afea-a56fe253e21b.jsonl（kind=measurement） |
| `23fb91d1-060d-4076-a020-97efd81d312b` | 0.0 | .bin/oni_helper/23fb91d1-060d-4076-a020-97efd81d312b.jsonl（kind=measurement） |
| `7b949c61-51d5-4d93-9567-08eaf622b048` | 0.0 | .bin/oni_helper/7b949c61-51d5-4d93-9567-08eaf622b048.jsonl（kind=measurement） |
| `aab9fb05-811f-4c5e-8aff-fbd0aae10caf` | 0.0 | .bin/oni_helper/aab9fb05-811f-4c5e-8aff-fbd0aae10caf.jsonl（kind=measurement） |
| `78ec5760-cb25-468c-814c-5ea11a2fde68` | 0.0 | .bin/oni_helper/78ec5760-cb25-468c-814c-5ea11a2fde68.jsonl（kind=measurement） |
| `7cf5371b-2744-4265-89e7-d61b09196199` | 0.0 | .bin/oni_helper/7cf5371b-2744-4265-89e7-d61b09196199.jsonl（kind=measurement） |
| `f240652b-b083-4292-929f-8f1deae8773d` | 0.0 | .bin/oni_helper/f240652b-b083-4292-929f-8f1deae8773d.jsonl（kind=measurement） |
| `e19d7a81-1078-442b-9cc5-d823d97b73b3` | 0.0 | .bin/oni_helper/e19d7a81-1078-442b-9cc5-d823d97b73b3.jsonl（kind=measurement） |
| `046dce18-a7d6-4192-9849-a94d163e8f43` | 0.0 | .bin/oni_helper/046dce18-a7d6-4192-9849-a94d163e8f43.jsonl（kind=measurement） |
| **总计** | **0.0（1 个任务未记录）** | 按已知值求和，缺失任务单独标出 |