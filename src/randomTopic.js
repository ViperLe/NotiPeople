'use strict';

/**
 * Random Topic cho Gen Z (18-24 tuoi): bao gom ca chu de 18+ tao bao & doi song / tinh yeu / deep talk / tranh luan 2 phe.
 * Cac chu de tranh luan (debate) co san optionA / optionB de hien nut Vote 2 phe truc tiep!
 */

const CATEGORIES = {
  life: { label: '💬 Đời sống & Gen Z (18–24)', color: 0x3b82f6, badge: 'ĐỜI SỐNG 18–24' },
  love: { label: '💘 Tình yêu, Crush & Red Flag', color: 0xec4899, badge: 'TÌNH YÊU & CRUSH' },
  nsfw18: { label: '🌶️ 18+ Táo bạo & Thẳng thắn', color: 0xe11d48, badge: '18+ TÁO BẠO' },
  deep: { label: '🌙 Deep Talk đêm khuya', color: 0x6366f1, badge: 'DEEP TALK' },
  debate: { label: '🔥 Tranh luận 2 phe (Hot Take)', color: 0xf97316, badge: 'TRANH LUẬN 2 PHE' }
};

const TOPICS = [
  // ================= LIFE (18-24) =================
  {
    id: 'life_01',
    category: 'life',
    title: 'Áp lực đồng trang lứa (Peer Pressure) tuổi 18–24',
    question: 'Lướt mạng thấy bạn bằng tuổi mua xe, lương mấy chục triệu còn mình vẫn đang loay hoay — mọi người đối diện với cảm giác này kiểu gì?',
    followUps: [
      'Có lúc nào bạn muốn tắt hết mạng xã hội 1 tháng để đỡ so sánh mình với người khác không?',
      'Thành tựu nhỏ nhất gần đây khiến bạn tự hào về bản thân là gì?'
    ]
  },
  {
    id: 'life_02',
    category: 'life',
    title: 'Tháng lương đầu tiên bạn tiêu vào cái gì?',
    question: 'Hồi nhận tháng lương hoặc khoản tiền tự kiếm đầu tiên trong đời, bạn đã làm gì với nó — biếu bố mẹ, trả nợ hay "cháy phố" hết sạch?',
    followUps: [
      'Khoản tiêu tiền ngu nhất từ năm 18 tuổi tới giờ của bạn là gì?',
      'Nếu tháng sau đột nhiên có thêm 20 triệu rủng rỉnh, việc đầu tiên bạn làm là gì?'
    ]
  },
  {
    id: 'life_03',
    category: 'life',
    title: 'Bằng đại học thời này có còn quan trọng không?',
    question: 'Ngồi giảng đường 4 năm lấy tấm bằng rồi ra làm trái ngành đầy ra — theo anh em tuổi 18–24, học đại học đáng giá nhất ở điểm nào?',
    followUps: [
      'Nếu được chọn lại ngành học năm 18 tuổi, bạn có chọn lại ngành hiện tại không?',
      'Kỹ năng "ăn tiền" nhất bạn học được ngoài trường lớp là gì?'
    ]
  },
  {
    id: 'life_04',
    category: 'life',
    title: 'Ở chung trọ với bạn thân: Nên hay Tuyệt đối né?',
    question: 'Người ta hay bảo "muốn mất bạn thân cứ rủ ở chung trọ" — ai trong phòng từng dính drama ở ghép kể nghe chơi coi!',
    followUps: [
      'Thói quen sinh hoạt nào của bạn cùng phòng khiến bạn phát điên nhất?',
      'Bạn tự chấm mình là kiểu roommate mấy điểm trên 10?'
    ]
  },
  {
    id: 'life_05',
    category: 'life',
    title: 'Bỏ phố về quê hay bám trụ thành phố lớn?',
    question: 'Thành phố thì nhiều cơ hội nhưng áp lực tiền nhà, kẹt xe, khói bụi — ở tuổi 20–24, bạn chọn cày ở phố hay về quê sống chill?',
    followUps: [
      'Thu nhập bao nhiêu một tháng thì bạn thấy đủ sống thoải mái ở thành phố?',
      'Điều gì ở quê khiến bạn nhớ nhất mỗi khi đi xa?'
    ]
  },
  {
    id: 'life_06',
    category: 'life',
    title: 'Hội chứng "Con nhà người ta" trong gia đình',
    question: 'Tết hoặc họp mặt gia đình bị họ hàng hỏi "bao giờ lấy vợ/chồng", "lương tháng bao nhiêu" — bạn có chiêu gì né hoặc đáp trả cực khéo không?',
    followUps: [
      'Câu nói nào từ người lớn từng làm bạn chạnh lòng nhất?',
      'Bạn có hay tâm sự chuyện khó khăn ngoài xã hội với bố mẹ không, hay toàn giấu?'
    ]
  },
  {
    id: 'life_07',
    category: 'life',
    title: 'Lệch múi giờ sinh học của hệ Cú Đêm Gen Z',
    question: 'Cứ 11 giờ đêm là tự hứa ngủ sớm, xong 2 giờ sáng vẫn còn ngồi voice hoặc lướt Reels — vì sao tụi mình nghiện thức khuya thế nhỉ?',
    followUps: [
      'Kỷ lục thức trắng lâu nhất của bạn là bao nhiêu tiếng và vì lý do gì?',
      'Có phải ban đêm là lúc duy nhất bạn thấy thời gian thật sự thuộc về mình?'
    ]
  },
  {
    id: 'life_08',
    category: 'life',
    title: 'Tình bạn sau khi ra trường thay đổi thế nào?',
    question: 'Cấp 3 chơi thân như hình với bóng, lên đại học/đi làm mỗi đứa một nơi rồi im bặt — bạn giữ được bao nhiêu người bạn thân thật sự tới hiện tại?',
    followUps: [
      'Một người bạn như thế nào thì bạn coi là "bạn cả đời"?',
      'Bạn thích kiểu bạn nhắn tin mỗi ngày hay nửa năm mới gặp nhưng nói chuyện vẫn hợp?'
    ]
  },
  {
    id: 'life_09',
    category: 'life',
    title: 'Chuyện đi làm thêm thời sinh viên nhớ đời',
    question: 'Ai từng đi làm phục vụ, gia sư, chạy bàn hay thực tập gặp khách hãm / sếp khó tính — lên mic kể pha "sang chấn" nhất đi!',
    followUps: [
      'Công việc đầu tiên bạn làm trả bao nhiêu tiền 1 giờ?',
      'Bài học lớn nhất rút ra từ hồi đi làm thêm là gì?'
    ]
  },
  {
    id: 'life_10',
    category: 'life',
    title: 'Thứ xa xỉ nhất bạn sẵn sàng chi tiền ở tuổi 20+',
    question: 'Mỗi người có 1 "hố đen ví tiền" riêng: đồ công nghệ, giày dép, skin game, ăn uống hay du lịch — hố đen của bạn là gì?',
    followUps: [
      'Có món đồ nào mua xong thấy cực kỳ đáng tiền dù lúc mua hơi đau ví không?',
      'Bạn thuộc hệ tiết kiệm chắc tay hay "làm hết sức, tiêu hết mình"?'
    ]
  },
  {
    id: 'life_11',
    category: 'life',
    title: 'Cú sốc đầu tiên khi bước chân vào đời (tuổi 18–24)',
    question: 'Khoảnh khắc nào khiến bạn nhận ra: "Thôi xong, mình hết được làm trẻ con rồi"?',
    followUps: [
      'Nếu được quay lại làm học sinh cấp 3 trong 1 tuần, bạn sẽ làm gì?',
      'Điều gì ở tuổi trưởng thành hóa ra vui hơn bạn từng tưởng tượng?'
    ]
  },
  {
    id: 'life_12',
    category: 'life',
    title: 'AI đang thay đổi ngành học / công việc của bạn thế nào?',
    question: 'Tuổi 18–24 bây giờ học gì, làm gì cũng dính tới AI — bạn thấy AI giúp mình lên trình nhanh hơn hay làm mình lười suy nghĩ đi?',
    followUps: [
      'Bạn có sợ ngành mình đang theo sẽ bị AI thay thế trong 5 năm tới không?',
      'Việc bựa nhất bạn từng nhờ AI làm hộ là gì?'
    ]
  },

  // ================= LOVE & CRUSH =================
  {
    id: 'love_01',
    category: 'love',
    title: 'Bạn thân khác giới có thật sự trong sáng không?',
    question: 'Câu hỏi kinh điển chia rẽ nhân loại: Nam nữ chơi cực thân với nhau có thật sự không có chút tình cảm nào, hay chỉ là 1 người giấu kỹ?',
    followUps: [
      'Nếu người yêu bạn có một "anh trai mưa" hoặc "em gái mưa" cực thân, bạn xử lý sao?',
      'Có ai trong phòng từng lỡ thích bạn thân của mình chưa?'
    ]
  },
  {
    id: 'love_02',
    category: 'love',
    title: 'Red Flag nào khiến bạn "quay xe" ngay buổi hẹn đầu?',
    question: 'Đi hẹn hò lần đầu, chỉ cần đối phương làm 1 hành động này là bạn tụt mood về âm ngay lập tức — hành động đó là gì?',
    followUps: [
      'Ngược lại, một "Green Flag" nhỏ xíu nhưng khiến bạn đổ đứ đừ ngay lập tức?',
      'Bạn từng bỏ qua Red Flag nào vì đối phương quá đẹp/quá cuốn rồi sau đó hối hận chưa?'
    ]
  },
  {
    id: 'love_03',
    category: 'love',
    title: 'Chia tiền khi hẹn hò: 50/50, ai mời người đó trả hay sao?',
    question: 'Ở tuổi 18–24 nhiều người vẫn đang đi học hoặc mới đi làm, chuyện tiền nong khi đi date nên chia thế nào cho cả hai đều thoải mái?',
    followUps: [
      'Bạn có ngại nếu đối phương đề nghị share đôi hóa đơn ngay buổi đầu không?',
      'Chuyện quà cáp ngày lễ (Valentine, 8/3, sinh nhật) có quan trọng giá trị tiền không?'
    ]
  },
  {
    id: 'love_04',
    category: 'love',
    title: 'Quay lại với người yêu cũ: Nên thử hay Tuyệt đối cấm?',
    question: 'Người ta bảo quay lại với người yêu cũ như đọc lại cuốn sách đã biết kết cục — nhưng có trường hợp nào "cả hai đã trưởng thành hơn" thật không?',
    followUps: [
      'Lý do chia tay nào là "không thể cứu vãn" đối với bạn?',
      'Sau khi chia tay, bạn thuộc hệ block sạch hay vẫn giữ làm bạn bình thường?'
    ]
  },
  {
    id: 'love_05',
    category: 'love',
    title: 'Yêu xa thời sinh viên / mới đi làm có trụ nổi không?',
    question: 'Kẻ du học, người khác thành phố — yếu tố nào quyết định một cặp yêu xa đi được tới cuối cùng hay toang giữa đường?',
    followUps: [
      'Bạn chịu được yêu xa tối đa bao lâu nếu không gặp mặt trực tiếp?',
      'Điều khó chịu nhất khi yêu xa là thiếu cảm giác an toàn hay thiếu sự hiện diện?'
    ]
  },
  {
    id: 'love_06',
    category: 'love',
    title: 'Mối tình đầu hay mối tình năm 20 tuổi khó quên hơn?',
    question: 'Tình đầu ngây thơ cấp 3 với mối tình sâu đậm năm 20+ đã biết nghĩ tới tương lai — mối tình nào để lại sẹo hoặc kỷ niệm đậm hơn?',
    followUps: [
      'Bài học lớn nhất người yêu cũ để lại cho bạn là gì?',
      'Mất bao lâu để bạn thật sự move on sau một mối tình nghiêm túc?'
    ]
  },
  {
    id: 'love_07',
    category: 'love',
    title: 'Yêu người bằng tuổi, lớn tuổi hơn hay nhỏ tuổi hơn?',
    question: 'Trải nghiệm thực tế của anh em: yêu "chị đẹp / anh lớn" chững chạc thích hơn, hay yêu bằng tuổi cãi nhau chí chóe vui hơn?',
    followUps: [
      'Khoảng cách tuổi tác tối đa bạn chấp nhận được là bao nhiêu?',
      'Con trai bằng tuổi có thật sự hay "trẻ con" hơn con gái cùng tuổi không?'
    ]
  },
  {
    id: 'love_08',
    category: 'love',
    title: 'Kiểm soát điện thoại người yêu: Quyền lợi hay Mất niềm tin?',
    question: 'Yêu nhau có nên biết mật khẩu điện thoại, định vị nhau 24/7 không, hay ai cũng cần không gian riêng?',
    followUps: [
      'Nếu bạn vô tình thấy tin nhắn mập mờ trên máy người yêu, bạn hỏi thẳng hay âm thầm điều tra?',
      'Ghen ở mức nào thì dễ thương, còn mức nào thì thành toxic?'
    ]
  },
  {
    id: 'love_09',
    category: 'love',
    title: 'Hẹn hò qua App (Tinder/Bumble) hay Duyên ngoài đời?',
    question: 'Gen Z bây giờ quẹt app đầy ra — theo mọi người có tìm được tình yêu nghiêm túc trên app hẹn hò không, hay toàn trap?',
    followUps: [
      'Có ai từng gặp pha "ảnh trên mạng một đằng, ngoài đời một nẻo" chưa?',
      'Kinh nghiệm nhận biết "trap boy / trap girl" chuẩn không cần chỉnh của bạn là gì?'
    ]
  },
  {
    id: 'love_10',
    category: 'love',
    title: 'Tình yêu tuổi trẻ: Nên ưu tiên sự nghiệp hay yêu hết mình?',
    question: 'Tuổi 18–24 vừa muốn tập trung cày sự nghiệp, vừa sợ bỏ lỡ thanh xuân — nếu bắt buộc phải đánh đổi thời gian, bạn nghiêng về bên nào?',
    followUps: [
      'Người yêu lý tưởng sẽ đồng hành khi bạn chưa có gì hay gặp nhau khi cả hai đã ổn định?',
      'Có nên kết hôn trước 25 tuổi không?'
    ]
  },

  // ================= 18+ TAO BAO & THANG THAN =================
  {
    id: 'nsfw_01',
    category: 'nsfw18',
    title: 'Sống thử trước hôn nhân ở tuổi 18–24: Nên hay Không?',
    question: 'Nhiều cặp Gen Z chọn dọn về ở chung để xem có hợp lối sống không trước khi tính xa — góc nhìn thật lòng của anh em về "sống thử" là gì?',
    followUps: [
      'Theo bạn, ai thường chịu thiệt hơn nếu sống thử xong rồi chia tay?',
      'Yêu bao lâu thì mới nên tính chuyện dọn về ở chung?'
    ]
  },
  {
    id: 'nsfw_02',
    category: 'nsfw18',
    title: 'Quan điểm thẳng thắn về FWB / Tình một đêm (ONS)',
    question: 'Thế hệ 18–24 cởi mở hơn xưa rất nhiều, chuyện FWB hay ONS không còn hiếm — bạn thấy đó là quyền tự do cá nhân hay dễ tự làm tổn thương mình?',
    followUps: [
      'Bạn có ngại nếu biết người yêu hiện tại từng có mối quan hệ FWB trong quá khứ không?',
      'Liệu FWB có bao giờ giữ được ranh giới không nảy sinh tình cảm thật không?'
    ]
  },
  {
    id: 'nsfw_03',
    category: 'nsfw18',
    title: 'Xếp hạng thật lòng: Ngoại hình – Tính cách – Kinh tế – Độ hợp "chuyện ấy"',
    question: 'Bỏ hết lời nói đạo lý đi! Nếu phải xếp hạng 4 yếu tố trên từ 1 đến 4 trong một mối quan hệ nghiêm túc, thứ tự thật của bạn là gì?',
    followUps: [
      'Một mối quan hệ cực kỳ hợp tính nhưng lại lệch pha chuyện gần gũi có đi xa được không?',
      'Yếu tố nào bạn từng nghĩ không quan trọng nhưng lớn lên mới thấy cực kỳ quan trọng?'
    ]
  },
  {
    id: 'nsfw_04',
    category: 'nsfw18',
    title: 'Có nên hỏi về "quá khứ tình trường" của người yêu không?',
    question: 'Biết quá nhiều về người yêu cũ hay số lượng mối tình trước của đối phương — bạn thuộc hệ "biết hết cho rõ" hay "thà không biết đỡ đau đầu"?',
    followUps: [
      'Quá khứ tình trường thế nào thì khiến bạn bắt đầu thấy hơi lấn cấn?',
      'Nếu người yêu hỏi thật về quá khứ của bạn, bạn có kể 100% không?'
    ]
  },
  {
    id: 'nsfw_05',
    category: 'nsfw18',
    title: 'Độ tuổi và thời điểm phù hợp để tiến tới bước gần gũi?',
    question: 'Yêu 1 tuần, 3 tháng, 1 năm hay sau khi cưới — theo góc nhìn 18+ của anh em, bao lâu là hợp lý hay cứ thuận theo cảm xúc miễn an toàn?',
    followUps: [
      'Điều quan trọng nhất để cả hai thấy an toàn và tôn trọng nhau là gì?',
      'Sự chủ động từ phía đối phương là điểm cộng cực lớn hay hơi ngại?'
    ]
  },
  {
    id: 'nsfw_06',
    category: 'nsfw18',
    title: 'Gu "hấp dẫn" bí mật không nói với người ngoài',
    question: 'Mỗi người đều có 1 chi tiết cực cuốn ở người khác phái (giọng trầm, mùi nước hoa, bàn tay, xương quai xanh, ánh mắt...) — điểm yếu chết người của bạn là gì?',
    followUps: [
      'Một câu nói hoặc hành động nhỏ nào khiến bạn "rung rinh" cực mạnh?',
      'Giữa ngoại hình đẹp kiểu lạnh lùng và nét duyên dáng tinh nghịch, bạn đổ kiểu nào nhanh hơn?'
    ]
  },
  {
    id: 'nsfw_07',
    category: 'nsfw18',
    title: 'Chuyện "tự xử" & xem phim 18+ khi đã có người yêu',
    question: 'Câu hỏi thẳng thắn 18+: Khi đã có người yêu rồi mà đối phương vẫn thỉnh thoảng xem phim 18+ riêng — bạn thấy hoàn toàn bình thường hay thấy khó chịu?',
    followUps: [
      'Bạn có sẵn sàng nói chuyện cởi mở về sở thích riêng tư với người yêu không?',
      'Giáo dục giới tính ở trường hồi cấp 2–3 theo bạn thiếu nhất điều gì?'
    ]
  },
  {
    id: 'nsfw_08',
    category: 'nsfw18',
    title: 'Ranh giới của "ngoại tình tư tưởng" (Micro-cheating)',
    question: 'Nhắn tin thả thính vui, lưu ảnh hot girl/trai đẹp, hay đi bar quẩy sát người lạ khi đã có bồ — đâu là giới hạn đỏ bạn tuyệt đối không chấp nhận?',
    followUps: [
      'Ngoại tình tư tưởng và ngoại tình thể xác, cái nào đau hơn?',
      'Nếu bạn thân mình đang cắm sừng người yêu nó, bạn khuyên nó hay im lặng?'
    ]
  },
  {
    id: 'nsfw_09',
    category: 'nsfw18',
    title: 'Kỷ niệm "ngại muốn độn thổ" ở tuổi 18–24',
    question: 'Ai có pha quê độ, hớ hênh hoặc hiểu nhầm 18+ nào nhớ đời (kiểu quên tắt mic, nhắn nhầm nhóm gia đình, bị bắt gặp lúc đang hẹn hò) kể cho cả phòng cười ké!',
    followUps: [
      'Lúc đó bạn chữa cháy kiểu gì hay chỉ muốn biến mất khỏi Trái Đất?',
      'Bây giờ nghĩ lại thấy buồn cười hay vẫn còn nổi da gà?'
    ]
  },
  {
    id: 'nsfw_10',
    category: 'nsfw18',
    title: 'Đi nhậu / đi bar / đi club ở tuổi 18–24: Vui hay Dễ gặp biến?',
    question: 'Trải nghiệm đi bar, pub, nhậu tới bến của mọi người thế nào — có ai từng chứng kiến pha "say quá hóa rồ" nào của bạn bè chưa?',
    followUps: [
      'Khi say, tính cách bạn biến thành kiểu nào: đi ngủ, nói nhiều, khóc lóc hay cười không ngừng?',
      'Bạn có thoải mái để người yêu đi bar cùng hội bạn mà không có mình không?'
    ]
  },
  {
    id: 'nsfw_11',
    category: 'nsfw18',
    title: 'Bạn thân yêu người yêu cũ của mình — Chấp nhận hay Cạch mặt?',
    question: 'Tình huống cực căng: Bạn và người yêu cũ đã chia tay hơn 1 năm, bỗng một ngày thằng/con bạn thân nhắn tin xin phép quen lại người đó — bạn trả lời sao?',
    followUps: [
      'Còn nếu là bạn lỡ phải lòng người yêu cũ của bạn thân thì sao?',
      'Trong luật ngầm hội bạn, đây có phải điều cấm kỵ số 1 không?'
    ]
  },
  {
    id: 'nsfw_12',
    category: 'nsfw18',
    title: 'Tự chấm độ "đen tối" & độ "ngoan hiền" của bản thân',
    question: 'Trên thang điểm 10 (1 là ngây thơ tuyệt đối, 10 là chúa tể đen tối), bạn tự chấm mình mấy điểm — và anh em trong phòng có đồng ý không?',
    followUps: [
      'Ai trong server Hooti Fruitti nhìn ngoài tưởng hiền nhưng bên trong "mặn" nhất?',
      'Ấn tượng ban đầu của bạn về nhóm này so với bây giờ khác nhau cỡ nào?'
    ]
  },

  // ================= DEEP TALK =================
  {
    id: 'deep_01',
    category: 'deep',
    title: 'Nỗi sợ lớn nhất của bạn ở độ tuổi 18–24 là gì?',
    question: 'Bỏ hết vẻ ngoài tấu hài ban ngày đi — đêm khuya nằm một mình, điều gì khiến bạn lo lắng hoặc sợ nhất cho 5 năm tới?',
    followUps: [
      'Bạn sợ thất bại về tiền bạc, sợ cô đơn hay sợ làm gia đình thất vọng hơn?',
      'Khi stress nặng nhất, cách xả của bạn là nói ra hay tự chịu một mình?'
    ]
  },
  {
    id: 'deep_02',
    category: 'deep',
    title: 'Gửi 1 tin nhắn dài đúng 1 câu cho bản thân năm 18 tuổi',
    question: 'Nếu có cỗ máy thời gian gửi đúng 1 câu nhắn về cho chính mình ngày thi đại học xong (hoặc năm 18 tuổi), bạn sẽ nhắn gì?',
    followUps: [
      'Quyết định nào trong quá khứ tuy khó khăn nhưng giờ nghĩ lại bạn thấy cực kỳ đúng đắn?',
      'Có điều gì bạn từng ước mình dám thử sớm hơn không?'
    ]
  },
  {
    id: 'deep_03',
    category: 'deep',
    title: 'Cô đơn giữa đám đông — Bạn có từng trải qua?',
    question: 'Có những hôm đi chơi rất đông, cười nói cả buổi nhưng về tới phòng lại thấy trống rỗng lạ thường — cảm giác đó đến từ đâu nhỉ?',
    followUps: [
      'Khi ở trạng thái tụt năng lượng như vậy, bạn cần ai đó ngồi nghe hay chỉ cần được ở yên một mình?',
      'Điều nhỏ bé nào luôn kéo tâm trạng bạn lên lại được?'
    ]
  },
  {
    id: 'deep_04',
    category: 'deep',
    title: 'Định nghĩa "hạnh phúc" ở tuổi 25 của bạn trông ra sao?',
    question: 'Tưởng tượng một ngày bình thường cực kỳ hạnh phúc của bạn năm 25–28 tuổi: sáng dậy ở đâu, làm gì, tối ăn cơm với ai?',
    followUps: [
      'Bạn muốn cuộc sống giàu có nhưng bận rộn, hay vừa đủ nhưng thật nhiều thời gian tự do?',
      'Ước mơ hồi bé của bạn giờ còn giữ được bao nhiêu phần trăm?'
    ]
  },
  {
    id: 'deep_05',
    category: 'deep',
    title: 'Lời xin lỗi hoặc lời cảm ơn bạn chưa bao giờ kịp nói',
    question: 'Trong đời có ai đó mà bạn luôn nợ họ một câu "cảm ơn" hoặc "xin lỗi" nhưng vì ngại hoặc đã mất liên lạc nên chưa nói được không?',
    followUps: [
      'Nếu hôm nay họ đột nhiên nhắn tin lại, bạn sẽ nói gì?',
      'Người có ảnh hưởng tích cực lớn nhất tới tính cách của bạn hiện tại là ai?'
    ]
  },
  {
    id: 'deep_06',
    category: 'deep',
    title: 'Mặt nạ tính cách: Bản thân trên mạng vs Ngoài đời',
    question: 'Có phải nhiều người trên Discord/mạng xã hội nói chuyện cực hài, cực tự tin nhưng ngoài đời gặp người lạ lại siêu hướng nội không?',
    followUps: [
      'Trong phòng này có ai là "hướng nội bán thời gian" — gặp đúng tần số mới nói không ngừng không?',
      'Điều gì ở bản thân mà bạn ước người khác hiểu đúng hơn?'
    ]
  },
  {
    id: 'deep_07',
    category: 'deep',
    title: 'Thất bại nào từng làm bạn suy sụp nhất nhưng giúp bạn lớn lên?',
    question: 'Ai cũng có ít nhất một cú vấp lớn từ 18–24 tuổi (rớt môn, thất tình, bị đuổi việc, mất tiền...) — cú ngã nào dạy bạn nhiều nhất?',
    followUps: [
      'Lúc đó ai là người ở bên vực bạn dậy?',
      'Giờ nhìn lại, bạn chấm sức chịu đựng của mình tăng lên mấy bậc?'
    ]
  },
  {
    id: 'deep_08',
    category: 'deep',
    title: 'Nếu biết chắc mình sẽ không thất bại, bạn sẽ làm gì?',
    question: 'Giả sử ngày mai có phép màu đảm bảo mọi việc bạn thử trong 2 năm tới đều thành công 100%, bạn sẽ bỏ hết để theo đuổi điều gì?',
    followUps: [
      'Thứ đang cản trở bạn bắt đầu điều đó ngay hôm nay là tiền, thời gian hay nỗi sợ?',
      'Bạn có sẵn sàng thử bước nhỏ đầu tiên trong năm nay không?'
    ]
  },

  // ================= DEBATE / HOT TAKE (co optionA & optionB de Vote 2 phe!) =================
  {
    id: 'debate_01',
    category: 'debate',
    title: 'Lương 35 triệu việc cực chán vs Lương 13 triệu đúng đam mê',
    optionA: 'Lương 35tr việc chán',
    optionB: 'Lương 13tr đúng đam mê',
    question: 'Chia 2 phe tranh luận gắt! Phe A: Lương 35 triệu nhưng ngày nào đi làm cũng chán, sếp khó tính. Phe B: Lương 13 triệu nhưng làm đúng nghề yêu thích, đồng nghiệp siêu vui. Bạn chọn phe nào?',
    followUps: [
      'Ở tuổi 22 thì chọn cày tiền trước hay chọn môi trường học hỏi trước?',
      'Đam mê không nuôi nổi ví tiền thì đam mê trụ được mấy tháng?'
    ]
  },
  {
    id: 'debate_02',
    category: 'debate',
    title: 'Yêu người cực giàu nhưng bận cả tuần vs Người bình thường luôn bên cạnh',
    optionA: 'Giàu nhưng bận cả tuần',
    optionB: 'Bình thường luôn ở cạnh',
    question: 'Nói thật không thảo mai! Phe A: Người yêu cực giàu, chiều tiền bạc nhưng 1 tuần chỉ gặp được 1 buổi. Phe B: Tài chính bình thường nhưng lúc nào bạn cần cũng có mặt. Chọn ngay!',
    followUps: [
      'Tiền có mua được cảm giác an toàn trong tình yêu không?',
      'Nếu bạn là người bận rộn kiếm tiền, bạn mong người yêu thông cảm tới mức nào?'
    ]
  },
  {
    id: 'debate_03',
    category: 'debate',
    title: '10 tỷ ngay lập tức NHƯNG cấm dùng Internet & Smartphone 5 năm',
    optionA: 'Lấy 10 tỷ & bỏ mạng 5 năm',
    optionB: 'Giữ Internet & Smartphone',
    question: 'Kèo thơm hay kèo bẫy? Nhận ngay 10 tỷ tiền mặt nhưng 5 năm tới chỉ được dùng điện thoại cục gạch, cấm Internet, cấm game, cấm mạng xã hội — bạn có ký hợp đồng không?',
    followUps: [
      'Với 10 tỷ mà không có mạng, bạn sẽ giết thời gian 5 năm đó bằng cách nào?',
      'Nếu rút xuống còn 2 tỷ cho 1 năm không Internet thì có dễ chốt hơn không?'
    ]
  },
  {
    id: 'debate_04',
    category: 'debate',
    title: 'Đọc được suy nghĩ người khác vs Quay ngược thời gian 5 phút',
    optionA: 'Đọc suy nghĩ người khác',
    optionB: 'Tua ngược thời gian 5p',
    question: 'Chọn 1 siêu năng lực cho tuổi 18–24: Đọc được suy nghĩ thật của người đối diện (cả crush lẫn sếp) HAY Tua ngược thời gian tối đa 5 phút mỗi ngày?',
    followUps: [
      'Đọc suy nghĩ người yêu có làm bạn hạnh phúc hơn hay chia tay sớm hơn?',
      'Nếu tua ngược được 5 phút, ứng dụng đầu tiên của bạn là gì (cờ bạc/chứng khoán hay gỡ mấy câu lỡ mồm)?'
    ]
  },
  {
    id: 'debate_05',
    category: 'debate',
    title: 'Sống chung với bố mẹ để tiết kiệm vs Ra ở riêng tự do nhưng tốn kém',
    optionA: 'Ở với bố mẹ tiết kiệm',
    optionB: 'Ra ở riêng tự do 100%',
    question: 'Ra trường đi làm ở cùng thành phố với gia đình: ở với bố mẹ tiết kiệm được chục triệu/tháng nhưng bị quản giờ giấc; ra ở riêng tự do 100% nhưng cuối tháng ăn mì tôm. Chọn phe nào?',
    followUps: [
      'Tự do đáng giá bao nhiêu tiền một tháng đối với bạn?',
      'Khi nào là thời điểm đẹp nhất để dọn ra ở riêng?'
    ]
  },
  {
    id: 'debate_06',
    category: 'debate',
    title: 'Bạn thân mượn tiền: Cho mượn giữ tình hay Từ chối để giữ bạn?',
    optionA: 'Cho mượn (trong khả năng)',
    optionB: 'Từ chối thẳng để giữ bạn',
    question: 'Kinh nghiệm xương máu tuổi 20+: Thằng bạn thân hỏi mượn một khoản kha khá — bạn sẽ cho mượn trong khả năng mất được, hay từ chối thẳng để khỏi sứt mẻ tình cảm?',
    followUps: [
      'Số tiền lớn nhất bạn từng cho bạn mượn mà chưa đòi được là bao nhiêu?',
      'Cách đòi nợ bạn thân tinh tế mà không mất lòng nhất là gì?'
    ]
  },
  {
    id: 'debate_07',
    category: 'debate',
    title: 'Hôn nhân hay Độc thân tự do cả đời?',
    optionA: 'Kết hôn lập gia đình',
    optionB: 'Độc thân tự do cả đời',
    question: 'Xu hướng Gen Z ngày càng ngại cưới, ngại sinh con — theo bạn, lấy vợ/lấy chồng là cột mốc cần có hay độc thân giàu có đi du lịch khắp nơi sướng hơn?',
    followUps: [
      'Nỗi sợ lớn nhất của bạn về chuyện kết hôn là gì (tài chính, ngoại tình hay mất tự do)?',
      'Độ tuổi lý tưởng để kết hôn theo bạn là bao nhiêu?'
    ]
  },
  {
    id: 'debate_08',
    category: 'debate',
    title: 'Quen người giống hệt tính mình vs Trái ngược hoàn toàn',
    optionA: 'Giống hệt tính mình',
    optionB: 'Trái ngược để bù trừ',
    question: 'Hai đứa cùng nóng tính / cùng nhây lầy thì vui hay dễ nổ tung? Còn một đứa nói nhiều một đứa ít nói thì bù trừ hay lệch sóng?',
    followUps: [
      'Tính cách nào của bản thân mà bạn THẤY MAY nếu người yêu KHÔNG giống mình?',
      'Bạn thích người yêu hài hước mỏ hỗn hay nhẹ nhàng tinh tế?'
    ]
  }
];

const recentTopicIds = [];
const MAX_RECENT = 20;

function pickTopic(category = 'random') {
  let pool =
    category && category !== 'random' && CATEGORIES[category]
      ? TOPICS.filter((t) => t.category === category)
      : TOPICS;

  if (!pool.length) pool = TOPICS;

  const fresh = pool.filter((t) => !recentTopicIds.includes(t.id));
  const candidates = fresh.length > 0 ? fresh : pool;
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];

  recentTopicIds.push(chosen.id);
  while (recentTopicIds.length > MAX_RECENT) recentTopicIds.shift();

  return {
    ...chosen,
    meta: CATEGORIES[chosen.category] || CATEGORIES.life
  };
}

function getTopicById(id) {
  const found = TOPICS.find((t) => t.id === id);
  if (!found) return null;
  return {
    ...found,
    meta: CATEGORIES[found.category] || CATEGORIES.life
  };
}

module.exports = { CATEGORIES, TOPICS, pickTopic, getTopicById };
