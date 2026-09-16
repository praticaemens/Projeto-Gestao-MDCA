def test_modelo_de_privilegio(capsys):
    from scripts.testa_privilegios import main

    codigo = main()
    assert codigo == 0, capsys.readouterr().out
