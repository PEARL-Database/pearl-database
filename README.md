# Thermodynamic database of material properties

<img height="200" alt="PEARL_logo_dark_cleaned" src="https://github.com/user-attachments/assets/8afcec23-4354-457d-ac54-15720b164157" />

This repository is the *backend* of the thermodynamic database of material properties for planetary modelling. The purpose of the database is to collect **thermodynamic properties of materials** and **equations of state (EOS)** that exist in the literature.

This repository serves 3 purposes:
- store thermodynamic properties and equations of state (EOS)
- provide users quick access to the available/existing data
- create a structure that can easily be injected in our *frontend* website

The *frontend* is our collaboration website, which you can find here:
1. PEARL website: [https://pearl-database-demo.onrender.com](https://pearl-database-demo.onrender.com)
2. About PEARL: [https://pearl-database-demo.onrender.com/about/](https://pearl-database-demo.onrender.com/about/)
3. PEARL's team: [https://pearl-database-demo.onrender.com/team/](https://pearl-database-demo.onrender.com/team/)

# How to use this database

1. Go to the `data` folder to manually navigate through the contents of the database. 
2. Check the [PEARL demo notebook](https://github.com/PEARL-Database/pearl-database/blob/main/PEARL_demo.ipynb) to see an example of usage.

# Contents of the repository

In this repository you will find:
- [data](data/) contains the data that constitutes the database.
- [docs](docs/) contains the documentation: [https://pearl-database.github.io/pearl-database/](https://pearl-database.github.io/pearl-database/).
- [modules](modules/) contains scripts and modules used to handle the database (in `data/`).
- [output](output/) contains figures and tables generated using the modules.
- [tests](tests/) contains test scripts, useful when adding new entries to verify it is loaded as intended.
- [scripts](scripts/) contains standalone scripts used to perform additional checks and build parts of the repository.
- [schemas](schemas/) contains reference information on properties of entries.

In the [data](data/) folder, each entry is structured as follows:
- One folder per peer-reviewed paper, named following the AAS Journals author-year convention. For example: wolf2015, wolfbower2018, chabrier2021a, etc. The name of the folder is the `source_id`.
- One `{source_id}_source.toml` containing bibliogrpahic information about the source.
- For every equation of state, one `{source_id}_{label}_eos.toml`, where `label` is a short text describing the eos.
- For every thermodynamic dataset, one `{source_id}_{label}_thermo.toml` and its corresponding `{source_id}_{label}_thermo.dat` files, where `label` is a short text describing the dataset.
- Raw datasets named as `{source_id}_{label}_thermo_raw.{extension}`. The database does not read these files, so these can be human-readable files, binary, pdf, archives, excel spreadsheets, etc.
- One `{source_id}_thermo.py` Python script that realizes all conversions from *raw* to *database-formatted* files.

# How to add more data

To add new entries or update information, there are 3 ways, ordered by preference:

1. **Creating a Pull Request (PR) from a fork** (most preferred)
2. **Using the entry generation tool**
3. **Using the content request form** (least preferred)

### 1. Creating a Pull Request (PR) from a fork
  - Fork the repository to your GitHub account.
  - Add new entries or update information about entries. If you are creating new entries, you can duplicate the [template folder](data/_template/) and fill it with relevant information. The templates follow the structure of entries described above.
  - Run all tests in [tests](tests/):
    - `python ./tests/test_load.py`: verifies that all files are read correctly. Does not guarantees that field content are correct.
    - `python ./tests/test_schemas.py`: verifies that all fields exist in the database. Does not guarantees that field content are correct.
  - If you made changes on your computer, push the changes from your local folder to your fork on GitHub. GitHub will detect your changes and offer you to open a **Pull Request**. Follow the steps to open the Pull Request.
  - The Pull Request will be reviewed by our team and ingested in the database.
  - For more information, you can read the official tutorial from GitHub: [Creating a pull request from a fork](https://docs.github.com/en/pull-requests/how-tos/create-pull-requests/creating-a-pull-request-from-a-fork)

### 2. Using the entry generation tool
  - Generate database (TOML) files using our online form [https://pearl-database.github.io/pearl-database/contribute/](https://pearl-database.github.io/pearl-database/contribute/): source, eos and thermo TOMLs described above.
  - Submit all files (TOML, data, raw data, scripts) **as a single archive** to our [entry submission form](https://docs.google.com/forms/d/e/1FAIpQLScR4fNirf2lpNXJzT7LR9QnPyNEUe-cHPtKRDgcdf-fwbU4jA/viewform?usp=header) or by [email to us](thepearldatabase@gmail.com).

### 3. Using the content request form
If you want to contribute to PEARL but unsure how to proceed, you can send us a [content request](https://docs.google.com/forms/d/e/1FAIpQLSftstLjyRFI_QHUJcg1xsdBVSfIpkdVIdQBl1ou_xs0jy_R4Q/viewform?usp=header), and we will do our best to assist you. Leaving your email address will allow us to follow-up with your request and make the process more efficient.


# All contributions are welcome

We welcome all forms of contributions: adding more data, reviewing existing data, adding new features, and overall any improvements to this repository.

See the [contributor guide](CONTRIBUTING.md) for local setup, template generation, documentation builds, and checks to run before opening a pull request.

# Credits

We are working on our first official release of the PEARL database. In the meantime, if you used PEARL (frontend or backend) please include the following in your acknowledgements:
```
This work has benefited from the PEARL database (https://github.com/PEARL-Database/pearl-database).
```
