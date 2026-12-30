-- E-postayla gelen yanıtın kimliği: aynı ileti yeniden okunursa ikinci kez mesaj olarak eklenmez.
ALTER TABLE "ethics_message" ADD COLUMN "epostaKimligi" TEXT;
