# Recorded house sales around Indianapolis (Marion, Hamilton, Hendricks, Johnson)

Written weekly by `sales/update.py` on the main branch. Don't edit by hand: every run replaces everything here.
No names of buyers, sellers or owners are read or kept.

```
sales file 2026 written 2026-12-11 | one-lot transfers {'Hamilton': 12657, 'Hendricks': 1553, 'Johnson': 2238, 'Marion': 15857}
sales file 2025 written 2026-12-11 | one-lot transfers {'Hamilton': 17733, 'Hendricks': 6197, 'Johnson': 5362, 'Marion': 21281}
sales file 2024 written 2026-02-27 | one-lot transfers {'Hamilton': 25056, 'Hendricks': 6753, 'Johnson': 4063, 'Marion': 21734}
sales file 2023 written 2025-02-07 | one-lot transfers {'Hamilton': 14340, 'Hendricks': 5125, 'Johnson': 3594, 'Marion': 20628}
lots 63294 | known from last time 63058 | new 236
school districts 60
Marion | new lots 29 | ponds and lakes 3730 | houses in the national inventory 274908
  looked up 29 | on the map 0 | with house facts 0 | didn't answer 0
Hamilton | new lots 179 | ponds and lakes 3222 | houses in the national inventory 111284
  looked up 179 | on the map 0 | with house facts 0 | didn't answer 0
Hendricks | new lots 20 | ponds and lakes 1807 | houses in the national inventory 58117
  looked up 20 | on the map 0 | with house facts 0 | didn't answer 0
Johnson | new lots 8 | ponds and lakes 2187 | houses in the national inventory 52764
  looked up 8 | on the map 0 | with house facts 0 | didn't answer 0
sales kept 69767 | left out {"not on the county's map": 236, 'no house number': 1}
Marion | by month {'2023-12': 400, '2024-01': 795, '2024-02': 996, '2024-03': 1202, '2024-04': 1251, '2024-05': 1307, '2024-06': 1198, '2024-07': 1276, '2024-08': 1244, '2024-09': 1147, '2024-10': 1187, '2024-11': 970, '2024-12': 1016, '2025-01': 782, '2025-02': 898, '2025-03': 1122, '2025-04': 1211, '2025-05': 1376, '2025-06': 1318, '2025-07': 1176, '2025-08': 1189, '2025-09': 1181, '2025-10': 1131, '2025-11': 899, '2025-12': 982, '2026-01': 611, '2026-02': 743, '2026-03': 818, '2026-04': 1183, '2026-05': 1345, '2026-06': 1388, '2026-07': 1249, '2026-08': 1103, '2026-09': 917, '2026-10': 864, '2026-11': 674}
Marion | three years 38149 | last 12 months 11316 | with house facts 11001 | with a subdivision 10637 | school district 11316 | bought shortly before 2087 | on the water 562 | last year against the years before 0.88
Marion | rules {"pairs": 185497, "smaller_higher": 0.754, "bands": {"10-25%": [0.671, 66166], "25-50%": [0.761, 63988], "over 50%": [0.845, 55343]}, "size": 0.409, "size_mid": 0.388, "year": -0.007, "flip": [0.182, 3289], "n": 28634, "water": {"all": 0.02, "n": 1486, "of": 8691, "under_1_acre": [0.012, 0.014, 675], "1_to_5_acres": [0.003, 0.013, 674], "over_5_acres": [0.168, 0.032, 176]}, "fixed_up": {"at": [0.54, 0.75, 0.89], "n": 1744, "sales": 23}}
Hamilton | by month {'2023-12': 178, '2024-01': 356, '2024-02': 364, '2024-03': 372, '2024-04': 503, '2024-05': 604, '2024-06': 603, '2024-07': 634, '2024-08': 618, '2024-09': 549, '2024-10': 560, '2024-11': 497, '2024-12': 488, '2025-01': 315, '2025-02': 364, '2025-03': 473, '2025-04': 525, '2025-05': 590, '2025-06': 664, '2025-07': 645, '2025-08': 585, '2025-09': 541, '2025-10': 577, '2025-11': 507, '2025-12': 501, '2026-01': 330, '2026-02': 416, '2026-03': 529, '2026-04': 560, '2026-05': 669, '2026-06': 663, '2026-07': 601, '2026-08': 520, '2026-09': 452, '2026-10': 389, '2026-11': 124}
Hamilton | three years 17866 | last 12 months 5482 | with house facts 5365 | with a subdivision 5100 | school district 5482 | bought shortly before 995 | on the water 526 | last year against the years before 0.98
Hamilton | rules {"pairs": 194194, "smaller_higher": 0.756, "bands": {"10-25%": [0.662, 77446], "25-50%": [0.774, 67773], "over 50%": [0.877, 48975]}, "size": 0.514, "size_mid": 0.54, "year": 0.033, "flip": [0.064, 1342], "n": 15676, "water": {"all": 0.047, "n": 1562, "of": 11307, "under_1_acre": [0.019, 0.01, 562], "1_to_5_acres": [0.036, 0.008, 890], "over_5_acres": [0.262, 0.022, 148]}, "fixed_up": {"at": [0.46, 0.69, 0.88], "n": 859, "sales": 46}}
Hendricks | by month {'2023-12': 108, '2024-01': 174, '2024-02': 209, '2024-03': 239, '2024-04': 236, '2024-05': 247, '2024-06': 266, '2024-07': 253, '2024-08': 294, '2024-09': 241, '2024-10': 321, '2024-11': 205, '2024-12': 217, '2025-01': 147, '2025-02': 190, '2025-03': 260, '2025-04': 289, '2025-05': 278, '2025-06': 305, '2025-07': 297, '2025-08': 344, '2025-09': 323, '2025-10': 302, '2025-11': 274, '2025-12': 241, '2026-02': 139, '2026-03': 238, '2026-04': 293, '2026-05': 248, '2026-06': 21, '2026-07': 39, '2026-09': 158, '2026-10': 28}
Hendricks | three years 7424 | last 12 months 1269 | with house facts 823 | with a subdivision 1113 | school district 1269 | bought shortly before 189 | on the water 72 | last year against the years before 0.44
Hendricks | rules {"pairs": 15706, "smaller_higher": 0.882, "bands": {"10-25%": [0.786, 5742], "25-50%": [0.911, 5663], "over 50%": [0.971, 4301]}, "size": 0.376, "size_mid": 0.361, "year": 0.017, "flip": [0.073, 111], "n": 3720, "water": {"all": 0.013, "n": 327, "of": 1872, "under_1_acre": [0.009, 0.016, 156], "1_to_5_acres": [0.01, 0.015, 174]}, "fixed_up": null}
Johnson | by month {'2023-12': 94, '2024-01': 122, '2024-02': 200, '2024-03': 209, '2024-04': 211, '2024-05': 261, '2024-06': 199, '2024-07': 210, '2024-08': 212, '2024-09': 202, '2024-10': 298, '2024-11': 236, '2024-12': 203, '2025-01': 143, '2025-02': 219, '2025-03': 208, '2025-04': 218, '2025-05': 223, '2025-06': 222, '2025-07': 210, '2025-08': 191, '2025-09': 195, '2025-10': 215, '2025-11': 158, '2025-12': 183, '2026-01': 72, '2026-02': 93, '2026-03': 105, '2026-04': 31, '2026-05': 213, '2026-06': 158, '2026-07': 173, '2026-08': 129, '2026-09': 124, '2026-10': 107, '2026-11': 81}
Johnson | three years 6328 | last 12 months 1352 | with house facts 1140 | with a subdivision 1093 | school district 1352 | bought shortly before 227 | on the water 137 | last year against the years before 0.57
Johnson | rules {"pairs": 19553, "smaller_higher": 0.853, "bands": {"10-25%": [0.749, 6982], "25-50%": [0.877, 6618], "over 50%": [0.948, 5953]}, "size": 0.418, "size_mid": 0.38, "year": 0.02, "flip": [0.081, 164], "n": 3910, "water": {"all": 0.011, "n": 418, "of": 2192, "under_1_acre": [0.012, 0.023, 111], "1_to_5_acres": [0.011, 0.015, 274], "over_5_acres": [0.05, 0.044, 45]}, "fixed_up": null}
```
