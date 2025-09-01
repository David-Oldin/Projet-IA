:- module(api, []).

% --- Modules nécessaires ---
:- use_module(library(http/thread_httpd)).
:- use_module(library(http/http_dispatch)).
:- use_module(library(http/http_json)).
:- use_module(library(http/http_server_files)).
:- use_module(library(http/http_parameters)).

% --- Stockage dynamique ---
:- dynamic enquete/2.
:- dynamic enquete_id/1.

% --- Mode debug ---
:- dynamic(debug_mode/0).
% :- asserta(debug_mode).  % décommente pour activer les logs

% --- Chargement des données ---
charger_donnees :-
    ( exists_file('donnees.pl')
    -> consult('donnees.pl'),
       ( debug_mode -> format('[INFO] Donnees chargees~n') ; true )
    ;  asserta(enquete_id(0)),
       ( debug_mode -> format('[INFO] Base vide, demarrage a 0~n') ; true )
    ).
:- charger_donnees.

% --- CORS global ---
set_cors_headers :-
    format('Access-Control-Allow-Origin: *~n'),
    format('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS~n'),
    format('Access-Control-Allow-Headers: Content-Type~n').

% --- POST /api/data, GET /api/list, OPTIONS ---
:- http_handler(root(api/data), data_handler, [prefix]).
data_handler(Request) :-
    set_cors_headers,
    ( member(method(options), Request) -> format('~n')
    ; member(method(post), Request) ->
        catch(
            (
                http_read_json_dict(Request, Enquete),
                (enquete_id(ID0) -> retract(enquete_id(ID0)) ; ID0 = 0),
                ID is ID0 + 1,
                asserta(enquete_id(ID)),
                asserta(enquete(ID, Enquete)),
                sauvegarder_donnees,
                reply_json_dict(_{id:ID, status:"ok"})
            ),
            Error,
            reply_json_dict(_{error:"Échec interne", details:Error})
        )
    ; member(method(get), Request) ->
        findall(_{id:ID, data:E}, enquete(ID, E), Liste),
        reply_json_dict(Liste)
    ).

% --- GET /api/list --- (si besoin séparé)
:- http_handler(root(api/list), list_handler, [prefix]).
list_handler(Request) :-
    set_cors_headers,
    ( member(method(options), Request) -> format('~n')
    ; member(method(get), Request) ->
        findall(_{id:ID, data:E}, enquete(ID, E), Liste),
        reply_json_dict(Liste)
    ).

% --- GET /api/detail/:id ---
:- http_handler(root(api/detail), detail_handler, [prefix]).
detail_handler(Request) :-
    set_cors_headers,
    ( member(method(options), Request) -> format('~n')
    ; memberchk(path(Path), Request),
      atom_concat('/api/detail/', IdAtom, Path),
      atom_number(IdAtom, Id),
      ( enquete(Id, Data) -> reply_json_dict(_{id:Id, data:Data})
      ; reply_json_dict(_{error:"Enquête introuvable"})
      )
    ).

% --- GET /api/analyse/:id ---
:- http_handler(root(api/analyse), analyse_handler, [prefix]).
analyse_handler(Request) :-
    set_cors_headers,
    ( member(method(options), Request) -> format('~n')
    ; memberchk(path(Path), Request),
      atom_concat('/api/analyse/', IdAtom, Path),
      atom_number(IdAtom, Id),
      ( enquete(Id, Data)
      -> analyser_culpabilite(Data, Resultat),
         reply_json_dict(Resultat)
      ; reply_json_dict(_{error:"Enquête introuvable"})
      )
    ).

% --- Analyse de culpabilité complète avec détails ---
analyser_culpabilite(Data, _{
    suspect: Nom,
    conclusion: Conclusion,
    niveau: Niveau,
    pourcentage: Pourcentage,
    details: _{
        mobile: MobileScore,
        preuves: PreuvesScore,
        presence: PresenceScore,
        blessures: BlessuresScore,
        arme: ArmeScore,
        fuite: FuiteScore,
        alibi_solide: AlibiScore
    }
}) :-
    % --- Nom du suspect ---
    ( get_dict(suspect, Data, S), get_dict(nom, S, Nom0) -> Nom = Nom0 ; Nom = "Inconnu" ),

    % --- Scores individuels ---
    ( score_mobile(Data, MobileScore) -> true ; MobileScore = 0 ),
    ( score_preuves(Data, PreuvesScore) -> true ; PreuvesScore = 0 ),
    ( score_presence(Data, PresenceScore) -> true ; PresenceScore = 0 ),
    ( score_blessures(Data, BlessuresScore) -> true ; BlessuresScore = 0 ),
    ( score_arme(Data, ArmeScore) -> true ; ArmeScore = 0 ),
    ( score_fuite(Data, FuiteScore) -> true ; FuiteScore = 0 ),
    ( score_alibi(Data, AlibiScore) -> true ; AlibiScore = 0 ),

    % --- Calcul du pourcentage total ---
    TotalScore is MobileScore + PreuvesScore + PresenceScore
                + BlessuresScore + ArmeScore + FuiteScore + AlibiScore,
    Pourcentage is min(max(TotalScore,0),100),

    % --- Détermination de la conclusion ---
    ( Pourcentage >= 80 -> Conclusion = 'coupable', Niveau = 'élevé'
    ; Pourcentage >= 50 -> Conclusion = 'suspect sérieux', Niveau = 'moyen'
    ; Pourcentage >= 20 -> Conclusion = 'possible suspect', Niveau = 'faible'
    ; Conclusion = 'peu probable', Niveau = 'très faible'
    ).


    % --- Score du mobile ---
score_mobile(Data, Score) :-
    get_dict(suspect, Data, S),
    get_dict(mobile, S, M),
    M \= "", !,
    % Score variable selon type de mobile
    ( M == "vol" -> Score = 20
    ; M == "menace" -> Score = 10
    ; Score = 5 ).
score_mobile(_, 0).

% --- Score des preuves ---
score_preuves(Data, Score) :-
    get_dict(preuves, Data, P),
    is_list(P), length(P, N), N > 0, !,
    Score is min(N * 5, 15).  % chaque preuve = 5 points, max 15
score_preuves(_, 0).

% --- Score présence sur le lieu ---
score_presence(Data, Score) :-
    get_dict(suspect, Data, S),
    get_dict(presence, S, Pres),
    ( Pres == "oui" -> Score = 25 ; Score = 0 ).
score_presence(_, 0).

% --- Score blessures ---
score_blessures(Data, Score) :-
    get_dict(suspect, Data, S),
    get_dict(blessures, S, B), B \= "", !,
    ( B == "légère" -> Score = 5
    ; B == "moyenne" -> Score = 10
    ; Score = 15 ).  % graves
score_blessures(_, 0).

% --- Score arme ---
score_arme(Data, Score) :-
    get_dict(suspect, Data, S),
    get_dict(arme, S, Ar), Ar \= "", !,
    ( Ar == "arme blanche" -> Score = 10
    ; Ar == "arme à feu" -> Score = 15
    ; Score = 5 ).
score_arme(_, 0).

% --- Score fuite ---
score_fuite(Data, Score) :-
    get_dict(suspect, Data, S),
    get_dict(fuite, S, F), F \= "", !,
    ( F == "partielle" -> Score = 5
    ; F == "totale" -> Score = 10
    ; Score = 0 ).
score_fuite(_, 0).

% --- Score alibi ---
score_alibi(Data, Score) :-
    alibi_solide(Data), !,
    Score = -40.  % réduit fortement le score
score_alibi(_, 0).

% --- Alibi solide ---
alibi_solide(Data) :-
    get_dict(suspect, Data, S),
    get_dict(alibi, S, A), A \= "",
    get_dict(temoin, S, T), T \= "",
    \+ alibi_douteux(Data).

% --- Alibi douteux ---
alibi_douteux(Data) :-
    get_dict(suspect, Data, S),
    ( get_dict(presence, S, "oui")
    ; get_dict(blessures, S, B), B \= ""
    ; get_dict(fuite, S, "oui")
    ).

% --- Sauvegarde ---
sauvegarder_donnees :-
    tell('donnees.pl'),
    write(':- dynamic enquete/2.'), nl,
    write(':- dynamic enquete_id/1.'), nl,
    listing(enquete/2),
    listing(enquete_id/1),
    told.

% --- Lancement serveur ---
server(Port) :-
    http_server(http_dispatch, [port(Port)]),
    format('Serveur demarre sur http://localhost:~w~n', [Port]).
