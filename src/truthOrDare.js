'use strict';

/**
 * Bo cau hoi & thu thach Truth or Dare 18+ bua bua cho nhom ban than trong phong voice.
 */

const TRUTHS_18 = [
  'Nụ hôn đầu đời của bạn diễn ra ở đâu, năm bao nhiêu tuổi và cảm giác lúc đó có quê không?',
  'Trong những người đang ngồi trong phòng voice này, nếu bắt buộc phải hẹn hò 1 tuần thì bạn chọn ai?',
  'Lần gần nhất bạn xem "phim tài liệu 18+" là khi nào? Trả lời thật, cấm nói dối!',
  'Điều xấu hổ nhất từng xảy ra khi bạn ở cạnh người yêu hoặc crush là gì?',
  'Bạn đã từng nhắn tin nhầm nội dung nhạy cảm hoặc nói xấu cho đúng đối tượng chưa? Kể chi tiết!',
  'Tật xấu ở nhà lúc ở một mình mà bạn không bao giờ dám cho ai biết là gì?',
  'Nếu được đổi cơ thể với một người trong server này trong 24 giờ, bạn chọn ai và làm gì đầu tiên?',
  'Người yêu cũ nào khiến bạn hối hận nhất khi quen? Vì sao?',
  'Bạn có từng "say nắng" ai đó trong lúc đang có người yêu chưa?',
  'Gu người yêu "mặn" nhất hoặc kỳ lạ nhất của bạn là kiểu người như thế nào?',
  'Kể tên một thứ bạn từng tìm kiếm trên Google ở chế độ ẩn danh mà nghĩ lại vẫn thấy mắc cỡ!',
  'Lần gần nhất bạn "bùng kèo" hoặc nói dối hội bạn để đi hẹn hò riêng là khi nào?',
  'Bạn từng bị ai đó phát hiện lúc đang làm chuyện "riêng tư" hoặc ngại ngùng chưa?',
  'Nếu mai tận thế và bạn chỉ được gọi 1 cuộc điện thoại tỏ tình thật lòng, bạn gọi cho ai?',
  'Trong phòng voice này, bạn thấy ai có giọng nói "cuốn" nhất và ai nói nhiều nhất?',
  'Số lần bạn từng "ghost" người khác hoặc bị người khác "ghost" là bao nhiêu?',
  'Bạn từng giả vờ ngủ hoặc giả vờ bận để né tin nhắn của ai trong server này chưa?',
  'Kỷ niệm say xỉn bựa nhất đời bạn là gì? Đã từng gọi điện khóc lóc cho người yêu cũ lúc say chưa?',
  'Điểm trên cơ thể người khác phái khiến bạn chú ý đầu tiên là gì? Nói thật không được giả trân!',
  'Nếu phải đánh giá độ "đen tối" trong đầu mình trên thang điểm 10, bạn tự chấm mấy điểm?',
  'Lần cuối bạn đi tắm mà quên mang quần áo hoặc bị cúp nước giữa chừng là lúc nào?',
  'Bạn có bí mật nào về một thành viên trong server này mà chưa từng tiết lộ không? Bật mí 1 gợi ý!'
];

const DARES_18 = [
  'Mở mic và nói thật ngọt ngào: "Anh yêu em nhiều lắm, đừng bỏ em nhé" bằng giọng nũng nịu nhất có thể!',
  'Chọn 1 người trong phòng voice và thả thính cực sến trong vòng 15 giây — cấm cười, cười là làm lại!',
  'Đổi biệt danh (nickname) của bạn trong server thành "Bé Ngoan 18+" trong 10 phút tới!',
  'Mở mic hát 1 đoạn nhạc sến hoặc nhạc thất tình với cảm xúc dạt dào nhất trong 15 giây!',
  'Rên hoặc thở dài 1 câu kiểu phim truyền hình kịch tính: "Trời ơi, sao anh nỡ đối xử với em như vậy!"',
  'Nhắn vào kênh #general một câu: "Tôi thừa nhận tôi là người bựa nhất cái server Hooti Fruitti này!"',
  'Đọc to một câu tỏ tình cực sến dành cho người đứng ngay dưới tên bạn trong danh sách phòng voice!',
  'Giả giọng một nhân vật anime dễ thương nói: "Onii-chan ơi, em đói quá đi mất!" trên mic!',
  'Trong 3 phút tới, mỗi câu bạn nói trong phòng voice phải kết thúc bằng chữ "ạ, chồng yêu" hoặc "ạ, vợ yêu"!',
  'Gửi ngay 1 emoji 🥵 hoặc 😘 vào tin nhắn gần nhất trong hộp thư của bạn (hoặc gửi vào #general nếu chơi hệ an toàn)!',
  'Khen thật lòng 3 ưu điểm "mlem" nhất của người vừa bấm lệnh /tod trước bạn!',
  'Nói liền 1 hơi không vấp: "Tôi hứa từ nay không bốc phét, không gánh tạ, không hóng drama nữa!"',
  'Tự miêu tả bản thân như đang quảng cáo trên app hẹn hò Tinder trong 20 giây ngay trên mic!',
  'Giả giọng MC đài truyền hình đọc bản tin nóng: "Tin khẩn, tối nay cả phòng voice đều đang ế bền vững!"',
  'Bật mic cười lớn 5 giây theo kiểu nhân vật phản diện chuẩn bị đi chinh phục thế giới!',
  'Gọi tên 1 người bất kỳ trong phòng và hỏi bằng giọng siêu nghiêm túc: "Tối nay rảnh không, đi ăn ốc với mình nhé?"',
  'Trong 2 phút tới, bạn chỉ được nói chuyện bằng giọng thì thầm ASMR sát mic!',
  'Tự thú một câu cực ngượng ngay trên mic mà bạn nghĩ ra trong 5 giây — chần chừ là thua!',
  'Chế nhanh 2 câu thơ lục bát có tên của 1 người đang ở trong phòng voice!',
  'Đọc nhanh 3 lần liên tiếp không vấp: "Nồi đồng nấu ốc, nồi đất nấu ếch" — vấp thì phải gọi cả phòng là "đại ca"!',
  'Đổi trạng thái (Custom Status) hoặc nhắn 1 câu: "Tuyển người yêu gấp, ưu tiên biết gánh game!"',
  'Nói bằng giọng siêu trầm ấm: "Chào em, anh đứng đây từ chiều, cho anh làm quen được không?"'
];

let lastTruthIdx = -1;
let lastDareIdx = -1;

function pickTruth() {
  let idx = Math.floor(Math.random() * TRUTHS_18.length);
  if (idx === lastTruthIdx) idx = (idx + 1) % TRUTHS_18.length;
  lastTruthIdx = idx;
  return TRUTHS_18[idx];
}

function pickDare() {
  let idx = Math.floor(Math.random() * DARES_18.length);
  if (idx === lastDareIdx) idx = (idx + 1) % DARES_18.length;
  lastDareIdx = idx;
  return DARES_18[idx];
}

function pickTod(mode) {
  let actual = mode;
  if (actual !== 'truth' && actual !== 'dare') {
    actual = Math.random() < 0.5 ? 'truth' : 'dare';
  }
  return {
    type: actual,
    prompt: actual === 'truth' ? pickTruth() : pickDare()
  };
}

module.exports = { pickTod, pickTruth, pickDare, TRUTHS_18, DARES_18 };
