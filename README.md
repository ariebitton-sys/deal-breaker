# Recorded house sales around Indianapolis (Marion, Hamilton, Hendricks, Johnson)

Written weekly by `sales/update.py` on the main branch. Don't edit by hand: every run replaces everything here.
No names of buyers, sellers or owners are read or kept.

```
sales file 2026 written 2026-12-25 | one-lot transfers {'Hamilton': 13446, 'Hendricks': 1594, 'Johnson': 2238, 'Marion': 15857}
sales file 2025 written 2026-12-25 | one-lot transfers {'Hamilton': 17733, 'Hendricks': 6197, 'Johnson': 5362, 'Marion': 21281}
sales file 2024 written 2026-02-27 | one-lot transfers {'Hamilton': 25056, 'Hendricks': 6753, 'Johnson': 4063, 'Marion': 21734}
sales file 2023 written 2025-02-07 | one-lot transfers {'Hamilton': 14340, 'Hendricks': 5125, 'Johnson': 3594, 'Marion': 20628}
lots 63260 | known from last time 63028 | new 232
school districts 60
the national inventory didn't answer: HTTP Error 404: Not Found
Marion | new lots 29 | ponds and lakes 3730 | houses in the national inventory -1
  looked up 29 | on the map 0 | with house facts 0 | didn't answer 0
the national inventory didn't answer: HTTP Error 404: Not Found
Hamilton | new lots 177 | ponds and lakes 3222 | houses in the national inventory -1
  looked up 177 | on the map 0 | with house facts 0 | didn't answer 0
the national inventory didn't answer: HTTP Error 404: Not Found
Hendricks | new lots 18 | ponds and lakes 1807 | houses in the national inventory -1
  looked up 18 | on the map 0 | with house facts 0 | didn't answer 0
the national inventory didn't answer: HTTP Error 404: Not Found
Johnson | new lots 8 | ponds and lakes 2187 | houses in the national inventory -1
  looked up 8 | on the map 0 | with house facts 0 | didn't answer 0
sales kept 69716 | left out {"not on the county's map": 232, 'no house number': 1}
Marion | by month {'2023-12': 183, '2024-01': 795, '2024-02': 996, '2024-03': 1202, '2024-04': 1251, '2024-05': 1307, '2024-06': 1198, '2024-07': 1276, '2024-08': 1244, '2024-09': 1147, '2024-10': 1187, '2024-11': 970, '2024-12': 1016, '2025-01': 782, '2025-02': 898, '2025-03': 1122, '2025-04': 1211, '2025-05': 1376, '2025-06': 1318, '2025-07': 1176, '2025-08': 1189, '2025-09': 1181, '2025-10': 1131, '2025-11': 899, '2025-12': 982, '2026-01': 611, '2026-02': 743, '2026-03': 818, '2026-04': 1183, '2026-05': 1345, '2026-06': 1388, '2026-07': 1249, '2026-08': 1103, '2026-09': 917, '2026-10': 864, '2026-11': 674}
Marion | three years 37932 | last 12 months 11063 | with house facts 10752 | with a subdivision 10404 | school district 11063 | bought shortly before 2033 | on the water 544 | last year against the years before 0.88
Marion | rules {"pairs": 183438, "smaller_higher": 0.751, "bands": {"10-25%": [0.669, 66060], "25-50%": [0.759, 63477], "over 50%": [0.844, 53901]}, "size": 0.408, "size_mid": 0.39, "year": -0.008, "flip": [0.182, 3272], "n": 28466, "water": {"all": 0.02, "n": 1479, "of": 8635, "under_1_acre": [0.012, 0.014, 671], "1_to_5_acres": [0.003, 0.014, 671], "over_5_acres": [0.169, 0.032, 176]}, "fixed_up": {"at": [0.54, 0.75, 0.89], "n": 1712, "sales": 22}}
Hamilton | by month {'2023-12': 83, '2024-01': 356, '2024-02': 364, '2024-03': 372, '2024-04': 503, '2024-05': 604, '2024-06': 603, '2024-07': 634, '2024-08': 618, '2024-09': 549, '2024-10': 560, '2024-11': 497, '2024-12': 488, '2025-01': 315, '2025-02': 364, '2025-03': 473, '2025-04': 525, '2025-05': 590, '2025-06': 664, '2025-07': 645, '2025-08': 585, '2025-09': 541, '2025-10': 577, '2025-11': 507, '2025-12': 501, '2026-01': 330, '2026-02': 416, '2026-03': 529, '2026-04': 560, '2026-05': 671, '2026-06': 663, '2026-07': 601, '2026-08': 521, '2026-09': 453, '2026-10': 405, '2026-11': 313, '2026-12': 123}
Hamilton | three years 18103 | last 12 months 5665 | with house facts 5519 | with a subdivision 5263 | school district 5665 | bought shortly before 1003 | on the water 544 | last year against the years before 0.97
Hamilton | rules {"pairs": 194432, "smaller_higher": 0.756, "bands": {"10-25%": [0.663, 77470], "25-50%": [0.774, 67812], "over 50%": [0.877, 49150]}, "size": 0.514, "size_mid": 0.54, "year": 0.032, "flip": [0.063, 1339], "n": 15847, "water": {"all": 0.048, "n": 1577, "of": 11453, "under_1_acre": [0.021, 0.01, 569], "1_to_5_acres": [0.036, 0.008, 896], "over_5_acres": [0.268, 0.022, 150]}, "fixed_up": {"at": [0.46, 0.7, 0.88], "n": 847, "sales": 46}}
Hendricks | by month {'2023-12': 48, '2024-01': 174, '2024-02': 209, '2024-03': 239, '2024-04': 236, '2024-05': 247, '2024-06': 266, '2024-07': 253, '2024-08': 294, '2024-09': 241, '2024-10': 321, '2024-11': 205, '2024-12': 217, '2025-01': 147, '2025-02': 190, '2025-03': 260, '2025-04': 289, '2025-05': 278, '2025-06': 305, '2025-07': 297, '2025-08': 344, '2025-09': 323, '2025-10': 302, '2025-11': 274, '2025-12': 241, '2026-02': 139, '2026-03': 238, '2026-04': 293, '2026-05': 248, '2026-06': 21, '2026-07': 39, '2026-09': 158, '2026-10': 28, '2026-11': 37}
Hendricks | three years 7401 | last 12 months 1238 | with house facts 810 | with a subdivision 1080 | school district 1238 | bought shortly before 176 | on the water 73 | last year against the years before 0.42
Hendricks | rules {"pairs": 15567, "smaller_higher": 0.882, "bands": {"10-25%": [0.786, 5682], "25-50%": [0.911, 5618], "over 50%": [0.971, 4267]}, "size": 0.377, "size_mid": 0.361, "year": 0.017, "flip": [0.072, 110], "n": 3696, "water": {"all": 0.013, "n": 324, "of": 1910, "under_1_acre": [0.007, 0.016, 156], "1_to_5_acres": [0.011, 0.015, 171]}, "fixed_up": null}
Johnson | by month {'2023-12': 46, '2024-01': 122, '2024-02': 200, '2024-03': 209, '2024-04': 211, '2024-05': 261, '2024-06': 199, '2024-07': 210, '2024-08': 212, '2024-09': 202, '2024-10': 298, '2024-11': 236, '2024-12': 203, '2025-01': 143, '2025-02': 219, '2025-03': 208, '2025-04': 218, '2025-05': 223, '2025-06': 222, '2025-07': 210, '2025-08': 191, '2025-09': 195, '2025-10': 215, '2025-11': 158, '2025-12': 183, '2026-01': 72, '2026-02': 93, '2026-03': 105, '2026-04': 31, '2026-05': 213, '2026-06': 158, '2026-07': 173, '2026-08': 129, '2026-09': 124, '2026-10': 107, '2026-11': 81}
Johnson | three years 6280 | last 12 months 1314 | with house facts 1109 | with a subdivision 1063 | school district 1314 | bought shortly before 216 | on the water 137 | last year against the years before 0.57
Johnson | rules {"pairs": 19414, "smaller_higher": 0.852, "bands": {"10-25%": [0.749, 6946], "25-50%": [0.877, 6571], "over 50%": [0.948, 5897]}, "size": 0.42, "size_mid": 0.38, "year": 0.019, "flip": [0.078, 161], "n": 3877, "water": {"all": 0.01, "n": 417, "of": 2179, "under_1_acre": [0.012, 0.023, 111], "1_to_5_acres": [0.01, 0.015, 273], "over_5_acres": [0.049, 0.043, 45]}, "fixed_up": null}
```
