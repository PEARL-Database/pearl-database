'''
Script that transforms the raw thermo data
"bethkenhagen2013_table1_thermo_raw.dat"
(Table I of Bethkenhagen, French & Redmer, J. Chem. Phys. 138, 234504 (2013))
into the database format file
"bethkenhagen2013_nh3_thermo.dat".

Raw units: rho [g/cm^3], T [K], p [GPa], u [kJ/g].
Rows marked "# *" in the raw file are the points marked with an asterisk
in Table I (uncertainty up to 5% instead of 2%); the marker is ignored here.
'''

import os
import pandas as pd

FOLDER = os.path.dirname("./data/bethkenhagen2013/")
INPUT_FILE = os.path.join(FOLDER, "bethkenhagen2013_table1_thermo_raw.dat")
OUTPUT_FILE = os.path.join(FOLDER, "bethkenhagen2013_nh3_thermo.dat")

if __name__ == "__main__":
    rows = []
    with open(INPUT_FILE) as f:
        for line in f:
            stripped = line.strip()
            if not stripped or stripped.startswith("#"):
                continue
            if '# *' in stripped:
                flag_dP_5pct = True 
            else:
                flag_dP_5pct = False 
            rho, T, p, u = [float(x) for x in stripped.split("#")[0].split()]
            rows.append((rho, T, p, u, flag_dP_5pct))

    df = pd.DataFrame(rows, columns=["rho", "T", "p", "u", "flag_dp_5pct"])

    df2 = pd.DataFrame()
    df2["rho[kg/m^3]"] = df["rho"] * 1e3            # g/cm^3 -> kg/m^3
    df2["P[Pa]"] = df["p"] * 1e9                    # GPa -> Pa
    df2["T[K]"] = df["T"]
    df2["u[J/kg]"] = df["u"] * 1e6                  # kJ/g -> J/kg

    # Artem Aguichine: adding uncertainty columns
    df2["dP[Pa]"] = df2["P[Pa]"]
    df2.loc[df["flag_dp_5pct"],"dP[Pa]"] = df2["P[Pa]"] * 0.05
    df2.loc[~df["flag_dp_5pct"],"dP[Pa]"] = df2["P[Pa]"] * 0.02

    for col in ["rho[kg/m^3]", "P[Pa]", "u[J/kg]", "dP[Pa]"]:
        df2[col] = df2[col].map(lambda x: f"{x:.6e}")

    df2.to_csv(OUTPUT_FILE, sep="\t", index=False)
